// Inputs are normalized by a trusted adapter. An allowlisted rule/file pair is
// a human risk assessment, never derived from a model or issue description.
export type Finding = { key:string; rule:string; file:string; type:string; severity:string; minutes:number }
export type Admission = { rule:string; file:string; confidence:number }
const severity = new Map([['INFO',1],['MINOR',2],['MAJOR',3]])
export function prioritize(findings: readonly Finding[], allowed: readonly Admission[], limit:number) {
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 100) throw new Error('Invalid scan limit')
  const groups = new Map<string,Finding[]>()
  for (const issue of findings) {
    if (!issue || typeof issue.key !== 'string' || !/^[a-zA-Z0-9:_-]{1,128}$/.test(issue.key)) continue
    const group = groups.get(issue.key) ?? []; group.push(issue); groups.set(issue.key,group)
  }
  const queued: {key:string;rule:string;file:string;score:number;acceptance:string[]}[] = []
  const skipped: {key:string;reason:string}[] = []
  for (const [key,group] of groups) {
    const i = group[0]; const rank = severity.get(i.severity)
    const entry = allowed.find(a => a.rule === i.rule && a.file === i.file)
    let reason = ''
    if (group.some(v => v.rule!==i.rule || v.file!==i.file || v.type!==i.type || v.severity!==i.severity || v.minutes!==i.minutes)) reason='conflicting discovery evidence'
    else if (!entry || typeof i.file!=='string' || !/^src\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.ts$/.test(i.file)) reason='not explicitly admitted'
    else if (i.type!=='CODE_SMELL' || !rank || !Number.isSafeInteger(i.minutes) || i.minutes<1 || i.minutes>30 || !Number.isFinite(entry.confidence) || entry.confidence<0.9 || entry.confidence>1) reason='risk or effort outside policy'
    if (reason) skipped.push({key,reason})
    else queued.push({key,rule:i.rule,file:i.file,score:rank!*100+entry!.confidence*10-i.minutes,acceptance:['Change only the admitted source file','Pass trusted tests and build','Confirm selected issue fixed and exact-revision gate passed']})
  }
  const byKey = (a:{key:string},b:{key:string}) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0
  queued.sort((a,b)=>b.score-a.score || byKey(a,b))
  for (const item of queued.slice(limit)) skipped.push({key:item.key,reason:'scan limit'})
  return {queued:queued.slice(0,limit),skipped:skipped.sort(byKey)}
}
