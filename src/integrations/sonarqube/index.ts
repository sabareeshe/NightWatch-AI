// Conservative v1 branch verifier. All identity inputs must come from trusted CI.
export type Target = { project: string; branch: string; sha: string; taskId: string }
export type Snapshot = Target & { analysisId: string; gate: 'OK'; issues: string[]; fixedIssue?: string }
const required = (ok: unknown, reason: string) => { if (!ok) throw new Error(reason) }
function validate(t: Target) {
  required([t.project,t.branch,t.taskId].every(x => typeof x === 'string' && x.trim().length > 0) && /^[0-9a-f]{40}$/.test(t.sha), 'Incomplete scan identity')
}
type Clock = { now(): number; wait(ms:number): Promise<void> }
const clockDefault: Clock = { now: () => performance.now(), wait: ms => new Promise(done => setTimeout(done,ms)) }
export function sonarClient(token: string, region: 'EU'|'US' = 'EU', transport: typeof fetch = fetch, clock: Clock = clockDefault) {
  required(typeof token === 'string' && token.trim() && ['EU','US'].includes(region), 'Missing Sonar configuration')
  const host = region === 'EU' ? 'https://sonarcloud.io' : 'https://sonarqube.us'
  return async function capture(t: Target, selected?: string): Promise<Snapshot> {
    validate(t)
    const deadline = clock.now() + 180000
    function remaining() {
      const ms = Math.floor(deadline - clock.now()); required(ms > 0, 'Sonar capture timed out'); return ms
    }
    async function pause(ms:number) {
      required(ms < remaining(), 'Sonar capture timed out'); await clock.wait(ms)
    }
    async function get(path: string, params: Record<string,string>) {
      const url = new URL('/api/'+path,host); url.search = new URLSearchParams(params).toString()
      for (let attempt=0;;attempt++) {
        const signal = AbortSignal.timeout(Math.min(15000,remaining()))
        let response: Response
        try { response = await transport(url,{method:'GET',redirect:'error',signal,headers:{Authorization:`Bearer ${token}`,Accept:'application/json'}}) }
        catch (error) {
          if (attempt >= 2 || !(error instanceof TypeError || signal.aborted)) throw new Error('Sonar request failed')
          await pause(1000 * 2**attempt); continue
        }
        if (response.status === 200) { const body = await response.json(); remaining(); return body }
        await response.body?.cancel()
        required(attempt < 2 && [408,429,500,502,503,504].includes(response.status), `Sonar read failed (${response.status})`)
        const hint = response.headers.get('retry-after')
        const delay = hint === null ? (response.status === 429 ? 60000 : 1000) * 2**attempt : /^\d+$/.test(hint) ? Number(hint)*1000 : Date.parse(hint)-Date.now()
        required(Number.isFinite(delay), 'Invalid retry-after'); await pause(Math.max(1000,delay))
      }
    }
    async function waitForTask() {
      for (let poll=1;poll<=30;poll++) {
        const {task} = await get('ce/task',{id:t.taskId})
        required(task?.id === t.taskId && task.type === 'REPORT' && task.componentKey === t.project,'CE task unrelated')
        if (task.status !== 'PENDING' && task.status !== 'IN_PROGRESS') return task
        if (poll < 30) await pause(5000)
      }
      throw new Error('CE polling limit reached')
    }
    const task = await waitForTask()
    required(task?.id === t.taskId && task.type === 'REPORT' && task.status === 'SUCCESS' && task.componentKey === t.project && typeof task.analysisId === 'string' && task.analysisId.trim(), 'CE task incomplete or unrelated')
    async function checkHead() {
      const {analyses} = await get('project_analyses/search',{project:t.project,branch:t.branch,ps:'1'})
      required(analyses?.[0]?.key === task.analysisId && analyses[0].revision === t.sha, 'Branch analysis/SHA mismatch')
    }
    await checkHead()
    const {projectStatus} = await get('qualitygates/project_status',{analysisId:task.analysisId})
    required(projectStatus?.status === 'OK', 'Quality gate not OK')
    const inventory = new Set<string>()
    let total: number | undefined
    for (let p=1;;p++) {
      const {issues,paging} = await get('issues/search',{componentKeys:t.project,branch:t.branch,resolved:'false',ps:'500',p:String(p)})
      required(Array.isArray(issues) && paging?.pageIndex === p && Number.isSafeInteger(paging.total) && paging.total >= 0 && paging.total <= 10000,'Invalid or oversized issue inventory')
      required((total === undefined || total === paging.total) && issues.length === Math.min(500,paging.total-inventory.size),'Incomplete issue inventory')
      total = paging.total
      for (const i of issues) {
        required(i?.project === t.project && typeof i.key === 'string' && i.key.trim(), 'Malformed issue identity')
        required(!inventory.has(i.key),'Duplicate issue key'); inventory.add(i.key)
      }
      if (inventory.size === total) break
    }
    const keys = [...inventory]
    if (selected !== undefined) {
      required(typeof selected === 'string' && selected.trim(), 'Missing selected issue key')
      const result = await get('issues/search',{issues:selected,componentKeys:t.project,branch:t.branch,resolved:'true'})
      const issue = result.issues?.[0]
      required(result.paging?.total === 1 && result.issues?.length === 1 && issue?.key === selected && issue.project === t.project && (issue.issueStatus === 'FIXED' || (!issue.issueStatus && issue.resolution === 'FIXED')), 'Selected issue not confirmed fixed')
    }
    await checkHead()
    return {...t,analysisId:task.analysisId,gate:'OK',issues:keys.sort((a,b)=>a.localeCompare(b)),fixedIssue:selected}
  }
}
// Pure replay; inputs must be authentic snapshots from capture, not agent assertions.
export function verifyEvidence(before: Snapshot, after: Snapshot, target: Target, selected: string) {
  validate(target)
  for (const s of [before,after]) {
    validate(s)
    required(s.project === target.project && s.branch === target.branch && s.gate === 'OK' && typeof s.analysisId === 'string' && s.analysisId.trim(),'Unrelated or incomplete evidence')
    required(Array.isArray(s.issues) && s.issues.every(k => typeof k === 'string' && k.trim()) && new Set(s.issues).size === s.issues.length,'Invalid inventory')
  }
  required(after.sha === target.sha && after.taskId === target.taskId && before.sha !== after.sha && before.analysisId !== after.analysisId && before.taskId !== after.taskId,'Wrong candidate identity')
  const initial = new Set(before.issues)
  required(initial.has(selected) && !after.issues.includes(selected) && after.fixedIssue === selected,'Selected issue not removed')
  required(after.issues.every(k => initial.has(k)), 'New unresolved issue detected')
  return {project:after.project,branch:after.branch,sha:after.sha,taskId:after.taskId,analysisId:after.analysisId,removedIssue:selected,gate:after.gate}
}
