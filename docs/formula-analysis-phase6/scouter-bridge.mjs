import {validateScouter} from '../../research/formula-analysis/phase6-observation.js';

// The host supplies expectedContext from the live model; it does not use the incoming packet as authority.
export function connectScouter(runtime) {
  let sequence=-1;
  function receive(packet,expectedContext,pick) {
    const checked=validateScouter(packet,expectedContext,sequence);
    if (!checked.accepted) return checked;
    const row=checked.readings.find(({name,value})=>name===pick && Number.isFinite(value));
    if (!row || !packet.presentation.selectedVisible || packet.presentation.assembly!=='whole') {
      return {accepted:false,reason:'要求した観測値が未確定・非表示・制作途中です'};
    }
    const scope={targetId:packet.scope.artworkId,processId:'math-art-observation',generation:runtime.snapshot().generation+1};
    const fresh=runtime.reset(scope);
    if (!fresh.ok) return {accepted:false,reason:fresh.reason};
    const start=runtime.apply({...scope,eventId:'observation-start-'+packet.sequence,seq:0,type:'start'});
    if (!start.ok) return {accepted:false,reason:start.reason};
    const result=runtime.apply({...scope,eventId:'observation-value-'+packet.sequence,seq:1,type:'result',
      payload:{value:row.value,unit:row.unit,source:'Math-Art-Lab '+packet.edition.head.slice(0,12)+' '+row.route}});
    if (!result.ok) return {accepted:false,reason:result.reason};
    sequence=packet.sequence;
    return {accepted:true,snapshot:runtime.snapshot()};
  }
  return {receive};
}
