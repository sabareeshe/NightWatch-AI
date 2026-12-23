// Public, read-only evidence probe for the single authorized repository. Never promotes a PR.
const repo = 'sabareeshe/nightwatch-target'
const project = 'sabareeshe_nightwatch-target'
const github = `https://api.github.com/repos/${repo}`
const sonar = 'https://sonarcloud.io'
function need(ok: unknown, reason: string): asserts ok { if (!ok) throw new Error(reason) }
export async function inspectPullRequest(pr: number, base: string, head: string, issue: string, transport: typeof fetch = fetch) {
  need(Number.isSafeInteger(pr) && pr > 0 && [base,head].every(s=>typeof s==='string' && s.length===40 && /^[a-f0-9]+$/.test(s)) && base!==head,'Invalid PR identity')
  need(typeof issue==='string' && /^[a-zA-Z0-9:_-]{1,160}$/.test(issue),'Invalid issue identity')
  async function read(url:string) {
    const r=await transport(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}})
    need(r.status===200,'Evidence unavailable'); return r.json()
  }
  async function current() {
    const p=await read(`${github}/pulls/${pr}`)
    need(p.number===pr && p.state==='open' && p.base?.repo?.full_name===repo && p.base.ref==='main' && p.base.sha===base && p.head?.repo?.full_name===repo && p.head.sha===head,'PR identity changed')
  }
  async function check() {
    const page=await read(`${github}/commits/${head}/check-runs?filter=latest&per_page=100`)
    need(Array.isArray(page.check_runs) && page.total_count===page.check_runs.length,'Incomplete check inventory')
    const checks=page.check_runs.filter((c:any)=>c.app?.id===12526 && c.app.slug==='sonarqubecloud' && c.name==='SonarCloud Code Analysis')
    need(checks.length===1,'Missing or ambiguous Sonar check'); const c=checks[0]
    need(c.head_sha===head && c.status==='completed' && c.conclusion==='success' && Number.isSafeInteger(c.id) && c.id>0,'Sonar check did not pass for head')
    const details=`${sonar}/dashboard?${new URLSearchParams({id:project,pullRequest:String(pr)})}`
    need(c.details_url===details,'Check not bound to target PR')
    return c.id as number
  }
  await current(); const checkId=await check()
  const params=new URLSearchParams({componentKeys:project,pullRequest:String(pr),issues:issue,resolved:'true'})
  const fixed=await read(`${sonar}/api/issues/search?${params}`)
  const i=fixed.issues?.[0]
  need(fixed.paging?.total===1 && Array.isArray(fixed.issues) && fixed.issues.length===1 && i?.key===issue && i.project===project,'Missing or ambiguous selected issue')
  // Reject contradictory modern/legacy fields; a resolved filter alone also matches non-fixes.
  const fixedStatus=i.issueStatus==='FIXED' || (i.issueStatus===undefined && i.resolution==='FIXED' && i.status==='CLOSED')
  need(fixedStatus && (i.resolution===undefined || i.resolution==='FIXED') && (i.status===undefined || i.status==='CLOSED'),'PR issue row does not explicitly report FIXED')
  params.delete('issues'); params.set('resolved','false'); params.set('ps','1')
  const open=await read(`${sonar}/api/issues/search?${params}`)
  need(open.paging?.total===0 && Array.isArray(open.issues) && open.issues.length===0,'PR has unresolved issues or incomplete evidence')
  need(await check()===checkId,'Sonar check replaced'); await current()
  return {repo,project,pr,base,head,checkId,observedFixedIssue:issue,analysisBoundResolution:false as const,scope:'PR observations only',promotionAuthorized:false as const}
}
