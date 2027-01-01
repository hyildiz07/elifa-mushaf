import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');

function fn(name){
  const start=html.search(new RegExp('(?:async )?function '+name+'\\('));
  assert.ok(start>=0,'missing function '+name);
  const lineEnd=html.indexOf('\n',start),line=html.slice(start,lineEnd).trimEnd();
  return html.slice(start,line.endsWith('}')?lineEnd:html.indexOf('\n}',start)+2);
}

function block(prefix){
  const start=html.indexOf(prefix);
  assert.ok(start>=0,'missing block '+prefix);
  return html.slice(start,html.indexOf('\n};',start)+3);
}

function singleLine(prefix){
  const line=html.split('\n').find(l=>l.startsWith(prefix));
  assert.ok(line,'missing line '+prefix);
  return line;
}

function harness(initial={}){
  const nodes=new Map(),classes=new Map(),heard=[],toasts=[];
  const makeNode=id=>{
    if(!nodes.has(id)){
      const set=new Set();
      classes.set(id,set);
      nodes.set(id,{
        id,dataset:{},attrs:{},textContent:'',value:'',
        classList:{
          add:c=>set.add(c),
          remove:c=>set.delete(c),
          contains:c=>set.has(c),
          toggle:(c,force)=>force===undefined?(set.has(c)?(set.delete(c),false):(set.add(c),true)):(force?(set.add(c),true):(set.delete(c),false))
        },
        setAttribute(k,v){this.attrs[k]=v;},
        addEventListener(){}
      });
    }
    return nodes.get(id);
  };
  let mode=initial.mode||'range';
  const c=vm.createContext({
    SET:{reciter:223,speed:1,rep:5,combineRep:5,rangeRep:10,repOn:false,cumu:false,studyMode:mode,...initial.SET},
    SURAHS:[{n:5,tr:'Fâtiha'}],curS:1,curAy:1,visAy:1,studyRange:initial.studyRange||null,
    splitAy:null,splitParts:[],selA:initial.selA??null,selB:initial.selB??null,
    AD_:{ay:{1:[0,1000],2:[1000,2000],3:[2000,3000],4:[3000,4000],5:[4000,5000]},audio:{pause(){},paused:false}},
    normalChapterAudio:null,plan:[],pi:0,pr:0,pieceCursor:0,planCycle:0,planCycleTemplate:null,
    pendingPracticeTransition:null,completedStudyRounds:false,completedStepRepeatKey:null,
    playing:false,pausedAtMs:null,waiting:null,pendingFn:null,lastLbl:'',htmlBtimer:null,useWA:false,
    srcNode:{},clipAudio:null,htmlPlaybackWatch:null,raf:null,audioRequestId:0,stepRequestId:0,
    $:makeNode,document:{querySelector:sel=>sel==='.repctl'?makeNode('repctl'):null},
    window:{
      elifaPracticeMode:()=>mode,
      elifaSetPracticeMode:v=>{mode=v;c.SET.studyMode=v;},
      elifaT:k=>({repeat_scope_work:'Tüm çalışma',repeat_scope_verse:'Âyet âyet',repeat_scope_unit:'Âyet / parça',pb_combine:'1+2'})[k]||k
    },
    activeStudySplitSelection:()=>initial.splitSelection||null,
    audioTimingUnverified:()=>false,normalVersePlanReady:()=>true,unsafeNormalVerseStep:()=>false,
    normalVerseStep:(_a,from,to,o)=>({from,to,f:(from-1)*1000,t:to*1000,...o}),
    clearHTMLPlaybackWatch(){},cancelFade(){},stopSrc(){},cancelHTMLFade(){},clearHi(){},setIco(){},wake(){},
    updateStat(){},clearTimeout(){},cancelAnimationFrame(){},pauseThen:fn=>fn(),saveSet(){},
    syncSpeedBtn(){},syncPracticeControls:()=>{c.syncRep();c.syncRep2();c.syncCumu();c.syncCumu2();},
    toast:msg=>toasts.push(msg),
    curMs:()=>initial.curMs?initial.curMs():1500,
    stepBounds:st=>({f:st.f,t:st.t}),
    seekPlay:(f,t)=>heard.push([f,t]),
    goStep(){if(c.skipDisabledPracticeStep())return;c.syncPlaybackRepeatCounters();const st=c.plan[c.pi];heard.push([st.from??st.f,st.to??st.t]);},
    startFromPart:part=>heard.push(['part',part]),
    console
  });
  vm.runInContext('let repLongFired=false,repLongFired2=false,cumuLongFired=false,readerRepeatZero=false,splitRepeatZero=false,readerExplicitRangeScope=false;const lastPositiveRep={};',c);
  for(const name of [
    'rememberPositiveRep','restoreRepAfterZero','stepReps','planCycleReps','buildLadder','practiceUnit',
    'practicePlan','restartReadingPracticeAtCurrentAyah','queuePracticeModeChange','continueCurrentAyahWithoutCombine',
    'applyPendingPracticeTransition','advancePracticeCycle','skipDisabledPracticeStep','handleBoundary',
    'runPlan','finishPlan','stopPlan','playAyahProgram','syncRepeatScope','readerRepeatKey',
    'remainingReaderRepeats','remainingStudyRounds','splitRepeatKey','remainingStepRepeats',
    'syncPlaybackRepeatCounters','syncRep','syncRep2','syncCumu','syncCumu2',
    'adjustReaderRepeat','toggleSplitRepeat','adjustSplitRepeat','toggleSplitCombine'
  ])vm.runInContext(fn(name),c);
  for(const id of ['repTog','cumuTog'])vm.runInContext(block(`$('${id}').onclick=`),c);
  for(const id of ['repPlus','repMinus','repTog2','repPlus2','repMinus2','cumuTog2'])vm.runInContext(singleLine(`$('${id}').onclick=`),c);
  return {
    c,nodes,heard,toasts,
    mode:()=>mode,
    setCurMs:ms=>{c.curMs=()=>ms;},
    repCount:()=>Number(makeNode('repN').textContent),
    repOnUI:()=>makeNode('repctl').classList.contains('on')&&makeNode('repTog').attrs['aria-pressed']==='true',
    cumuOnUI:()=>makeNode('cumuTog').classList.contains('on')&&makeNode('cumuTog').attrs['aria-pressed']==='true'
  };
}

test('fluent reader playback + Tekrar restarts current ayah in verse mode and counts down 10→9→8…→1 then next ayah at 10',()=>{
  const h=harness({SET:{rep:5,rangeRep:10,repOn:false,cumu:false}});
  const {c,nodes,repCount,repOnUI}=h;
  const fluent=c.practicePlan({kind:'ayah',from:1,to:4},'range');
  c.runPlan(fluent);
  h.setCurMs(2500); // currently inside ayah 3 (2000..3000)

  nodes.get('repTog').onclick();
  assert.equal(h.mode(),'verse');
  assert.equal(c.SET.repOn,true);
  assert.equal(c.SET.rep,10);
  assert.equal(repOnUI(),true);
  assert.equal(c.plan[0].from,3,'restarts at currently playing ayah 3');
  assert.equal(repCount(),10);
  assert.equal(nodes.get('readerRepeatScope').textContent,'Âyet âyet');

  for(let expected=9;expected>=1;expected--){
    c.handleBoundary();
    assert.equal(repCount(),expected,`countdown shows ${expected} after pass`);
    assert.equal(c.plan[c.pi].from,3);
  }
  c.handleBoundary();
  assert.equal(c.plan[c.pi].from,4,'moves to ayah 4 after 10 passes');
  assert.equal(repCount(),10,'next ayah resets countdown to 10');
});

test('direct single-ayah tap in default range mode counts down 10→9→…→0 instead of freezing at 1',()=>{
  const h=harness({SET:{rep:10,rangeRep:10,repOn:true,cumu:false},mode:'range'});
  const {c,repCount}=h;
  c.playAyahProgram(2);
  assert.equal(c.plan.length,1);
  assert.equal(!c.plan.rangeCycles,true);
  assert.equal(repCount(),10);
  for(let expected=9;expected>=1;expected--){
    c.handleBoundary();
    assert.equal(repCount(),expected);
  }
  c.handleBoundary();
  assert.equal(c.playing,false);
  assert.equal(repCount(),0);
  assert.equal(c.SET.rep,10);
});

test('1+2 enforces minimum 3 with both active, preserves >=3, and counts down combined steps live',()=>{
  for(const initialRep of [0,1,2]){
    const h=harness({SET:{rep:initialRep,combineRep:initialRep,repOn:false,cumu:false}});
    h.nodes.get('cumuTog').onclick();
    assert.equal(h.c.SET.cumu,true);
    assert.equal(h.c.SET.repOn,true);
    assert.equal(h.c.SET.rep,3,`rep=${initialRep} upgrades to min 3`);
    assert.equal(h.c.SET.combineRep,3,`combineRep=${initialRep} upgrades to min 3`);
    assert.equal(h.repOnUI(),true);
    assert.equal(h.cumuOnUI(),true);
    assert.equal(h.repCount(),3);
  }
  const h10=harness({SET:{rep:10,combineRep:10,repOn:false,cumu:false}});
  h10.nodes.get('cumuTog').onclick();
  assert.equal(h10.c.SET.rep,10,'keeps >=3 count intact');
  assert.equal(h10.c.SET.combineRep,10);

  // Verify live countdown on combined step in cumulative mode
  const hc=harness({SET:{rep:1,combineRep:1,repOn:false,cumu:false}});
  hc.nodes.get('cumuTog').onclick();
  hc.c.runPlan(hc.c.practicePlan({kind:'ayah',from:1,to:2},'cumulative'));
  // 3x ayah 1 + 3x ayah 2 -> enters combined 1-2
  for(let i=0;i<6;i++)hc.c.handleBoundary();
  assert.equal(hc.c.plan[hc.c.pi].repeatKind,'combine');
  assert.equal(hc.nodes.get('readerRepeatScope').textContent,'1+2');
  assert.equal(hc.repCount(),3);
  hc.c.handleBoundary();assert.equal(hc.repCount(),2);
  hc.c.handleBoundary();assert.equal(hc.repCount(),1);
});

test('lowering manually 3→2→1 keeps both active, then 1→0 clears BOTH Tekrar and 1+2 and recovers cleanly',()=>{
  const h=harness({SET:{rep:2,combineRep:2,repOn:false,cumu:false}});
  const {c,nodes,repCount,repOnUI,cumuOnUI}=h;
  nodes.get('cumuTog').onclick();
  assert.deepEqual([c.SET.rep,repOnUI(),cumuOnUI()],[3,true,true]);

  nodes.get('repMinus').onclick();
  assert.deepEqual([c.SET.rep,repCount(),repOnUI(),cumuOnUI()],[2,2,true,true]);
  nodes.get('repMinus').onclick();
  assert.deepEqual([c.SET.rep,repCount(),repOnUI(),cumuOnUI()],[1,1,true,true]);

  // 1 -> 0 turns BOTH Tekrar and 1+2 off
  nodes.get('repMinus').onclick();
  assert.equal(c.SET.repOn,false);
  assert.equal(c.SET.cumu,false);
  assert.equal(repOnUI(),false);
  assert.equal(cumuOnUI(),false);
  assert.equal(repCount(),0);

  // From 0: + goes to 1 (Tekrar ON, 1+2 OFF)
  nodes.get('repPlus').onclick();
  assert.deepEqual([c.SET.rep,repCount(),repOnUI(),cumuOnUI()],[1,1,true,false]);

  // Back to 0 then Tekrar restores previous positive count (>=2 -> 2)
  nodes.get('repMinus').onclick();
  assert.equal(repCount(),0);
  nodes.get('repTog').onclick();
  assert.equal(repOnUI(),true);
  assert.equal(cumuOnUI(),false);
  assert.ok(c.SET.rep>=2&&repCount()===c.SET.rep,'Tekrar restores a usable positive count');

  // Back to 0 then 1+2 opens at min 3 with both active
  c.SET.rep=1;c.SET.combineRep=1;c.SET.repOn=false;vm.runInContext('readerRepeatZero=true;',c);
  nodes.get('cumuTog').onclick();
  assert.deepEqual([c.SET.rep,c.SET.combineRep,repCount(),repOnUI(),cumuOnUI()],[3,3,3,true,true]);
});

test('turning 1+2 OFF while Tekrar is ON keeps current ayah repeating in verse mode without combined steps',()=>{
  const h=harness({SET:{rep:4,combineRep:4,repOn:true,cumu:true},mode:'cumulative'});
  const {c,nodes,repCount,repOnUI,cumuOnUI}=h;
  c.runPlan(c.practicePlan({kind:'ayah',from:1,to:3},'cumulative'));
  c.handleBoundary(); // ayah 1 remaining: 3
  assert.equal(repCount(),3);
  nodes.get('cumuTog').onclick();
  assert.equal(h.mode(),'verse');
  assert.equal(cumuOnUI(),false);
  assert.equal(repOnUI(),true);
  assert.equal(repCount(),3,'preserves remaining count without restarting audio');
  assert.equal(c.plan.some(st=>st.repeatKind==='combine'),false,'future combined steps removed');
  for(let expected=2;expected>=1;expected--){
    c.handleBoundary();
    assert.equal(c.plan[c.pi].from,1);
    assert.equal(repCount(),expected);
  }
  c.handleBoundary();
  assert.equal(c.plan[c.pi].from,2,'advances directly to ayah 2 without 1+2');
});

test('turning Tekrar OFF while 1+2 is ON disables BOTH Tekrar and 1+2',()=>{
  const h=harness({SET:{rep:5,combineRep:5,repOn:true,cumu:true},mode:'cumulative'});
  h.nodes.get('repTog').onclick();
  assert.equal(h.c.SET.repOn,false);
  assert.equal(h.c.SET.cumu,false);
  assert.equal(h.repOnUI(),false);
  assert.equal(h.cumuOnUI(),false);
});

test('split screen controls apply identical min-3, sync-on, keep-repeat, and 0-clears-both rules',()=>{
  const h=harness({SET:{rep:1,combineRep:1,repOn:false,cumu:false}});
  const {c,nodes}=h;
  nodes.get('cumuTog2').onclick();
  assert.deepEqual([c.SET.cumu,c.SET.repOn,c.SET.rep,c.SET.combineRep],[true,true,3,3]);
  nodes.get('repMinus2').onclick();nodes.get('repMinus2').onclick();
  assert.deepEqual([c.SET.rep,c.SET.repOn,c.SET.cumu],[1,true,true]);
  nodes.get('repMinus2').onclick();
  assert.deepEqual([c.SET.repOn,c.SET.cumu,nodes.get('repN2').textContent],[false,false,0]);
  nodes.get('cumuTog2').onclick();
  assert.deepEqual([c.SET.repOn,c.SET.cumu,c.SET.rep,c.SET.combineRep],[true,true,3,3]);
  nodes.get('cumuTog2').onclick();
  assert.deepEqual([c.SET.repOn,c.SET.cumu],[true,false]);
  nodes.get('cumuTog2').onclick();
  nodes.get('repTog2').onclick();
  assert.deepEqual([c.SET.repOn,c.SET.cumu],[false,false]);
});

test('CSS includes high-specificity active rules for Tekrar and 1+2 across modern, Nahl, and Saray Gece themes',()=>{
  for(const pattern of [
    'body[data-family="modern"]:not([data-theme="nahlyildizlari"]) #pbar .repctl.on',
    'body[data-family="modern"]:not([data-theme="nahlyildizlari"]) #pbar .pbi.cumu.on',
    'body[data-theme="nahlyildizlari"] #pbar .repctl.on',
    'body[data-theme="nahlyildizlari"] #pbar .pbi.cumu.on',
    'body[data-theme="saraygece"] #pbar .repctl.on',
    'body[data-theme="saraygece"] #pbar .pbi.cumu.on'
  ]){
    assert.ok(html.includes(pattern),`missing CSS rule: ${pattern}`);
  }
});

test('activating 1+2 or hitting 0 while paused clears stale countdown offset and appVer displays v379',()=>{
  const h=harness({SET:{rep:5,combineRep:5,rangeRep:5,repOn:true,cumu:false},mode:'verse'});
  const {c,nodes,repCount,repOnUI,cumuOnUI}=h;
  c.runPlan(c.practicePlan({kind:'ayah',from:1,to:3},'verse'));
  c.handleBoundary();c.handleBoundary();
  assert.equal(c.pr,2);assert.equal(repCount(),3);
  c.pausedAtMs=1500;
  nodes.get('repMinus').onclick();assert.equal(repCount(),2);
  nodes.get('repMinus').onclick();assert.equal(repCount(),1);

  nodes.get('cumuTog').onclick();
  assert.equal(c.playing,false);
  assert.equal(c.pausedAtMs,null);
  assert.equal(c.SET.cumu,true);
  assert.equal(c.SET.repOn,true);
  assert.equal(repCount(),3,'stale paused pr must not keep #repN stuck at 1');
  assert.equal(repOnUI(),true);
  assert.equal(cumuOnUI(),true);

  nodes.get('repMinus').onclick();assert.equal(repCount(),2);
  nodes.get('repMinus').onclick();assert.equal(repCount(),1);
  nodes.get('repMinus').onclick();assert.equal(repCount(),0);
  assert.equal(repOnUI(),false);assert.equal(cumuOnUI(),false);
  nodes.get('repPlus').onclick();assert.equal(repCount(),1);assert.equal(repOnUI(),true);

  assert.ok(html.includes('<span id="appVer">v379</span>'));
});
