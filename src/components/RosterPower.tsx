'use client';
import {useEffect,useState} from 'react';
import {Zap, TrendingUp} from 'lucide-react';
import type {MatchPowerPlayerDTO, PlayerDTO} from '@/lib/types';
import {PlayerPortrait} from './PlayerPortrait';

export function RosterPower({roster,active,criterion,kind,onPlayer,disabled}:{
  roster:PlayerDTO[]; active:number;criterion?:string;kind:'role'|'booster';onPlayer:(id:number)=>void;disabled?:boolean;
}){
  const ids=roster.map(p=>p.id).join(',');
  const [data,setData]=useState<MatchPowerPlayerDTO[]>();
  const [failed,fail]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    fail(false);
    fetch('/api/power?ids='+ids,{signal:abort.signal,cache:attempt?'reload':'default'})
      .then(r=>{if(!r.ok) throw new Error();return r.json()})
      .then(d=>{if(!abort.signal.aborted)setData(d)})
      .catch(()=>{if(!abort.signal.aborted)fail(true)});
    return ()=>abort.abort();
  },[ids,attempt]);
  const ranked=roster.map(player=>{
    const stats=data?.find(s=>s.playerId===player.id);
    const role=kind==='role'&&criterion?stats?.roleRates[criterion]:undefined;
    const boost=kind==='booster'&&criterion?stats?.boosterRates[criterion]:undefined;
    const pct=role?.successPct??boost?.pct??null;
    const sample=role?.sample??boost?.sample??0;
    const hits=role?role.major+role.minor:boost?.triggered;
    return {player,stats,pct,sample,hits};
  }).sort((a,b)=>(b.pct??-1)-(a.pct??-1)||b.sample-a.sample);
  const top=ranked[0];
  return <aside className="min-w-0 border-l border-[#354860] bg-[#111f30] p-5" aria-label="Power View da minha fantasy">
    <div className="flex items-center gap-2 text-lg font-extrabold text-white"><Zap size={19} fill="currentColor" className="text-[#559aff]"/>Power View</div>
    <p className="mt-1 text-xs text-[#a0b4ca]">A minha fantasy · Últimos 5 jogos</p>
    <ol className="mt-4 space-y-2">
      {ranked.map(({player,pct,sample,hits,stats})=><li key={player.id}>
        <button type="button" disabled={disabled} onClick={()=>onPlayer(player.id)} aria-pressed={player.id===active} className={`flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left hover:bg-[#233b53] ${player.id===active?'border-[#529aff] bg-[#203951]':'border-[#2a3d52] bg-[#192b40]'}`}>
          <PlayerPortrait player={player} className="h-10 w-10 shrink-0 rounded-full bg-[#30465d] object-cover" fit="cover"/>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-1 text-[13px] font-bold text-white"><span className="truncate">{player.nickname}</span><span className="text-[#84e3bc]">{pct!==null?`${pct}%`:'—'}</span></span>
            <span className="my-1 block h-1 overflow-hidden rounded-full bg-[#091827]"><span className="block h-full bg-[#69d7ae]" style={{width:`${pct??0}%`}}/></span>
            <span className="block text-[11px] text-[#a6bbd0]">{!criterion?player.primaryRole:!data?failed?'Indisponível':'A carregar…':pct===null?'Sem dados':`${hits}/${sample} ${sample===1?'jogo':'jogos'}`}{criterion==='RAMBO'&&` · Faca: ${stats?.knifeKills??'—'}`}</span>
            {criterion==='CLUTCH' && stats?.clutchWins && <span className="block text-[10px] text-[#8ebeff]">{stats.clutchWins.slice(1).map((n,i)=>`1v${i+2}: ${n}`).join(' · ')}</span>}
          </span>
        </button>
      </li>)}
    </ol>
    <div aria-live="polite" className="mt-4 text-xs leading-relaxed text-[#aec2d7]">
      {failed?<button type="button" className="text-blue-300 underline" onClick={()=>retry(n=>n+1)}>Tentar carregar novamente</button>:!criterion?`Seleciona ${kind==='role'?'uma role':'um booster'} para comparar.`:!data?'A analisar jogos…':(top?.pct??0)>0?<p className="flex items-center gap-1.5 font-bold text-[#82e2bb]"><TrendingUp size={16}/> Sugestão: {top.player.nickname} · {top.pct}%</p>:top?.pct===0?'Nenhum acerto nos jogos avaliados.':criterion==='CLUTCH'?'Falta o detalhe das rondas para confirmar vitórias de 1v2 a 1v5.':criterion==='RAMBO'?'Faltam os registos de eliminações por arma.':'Ainda não há registos para este critério.'}
      <p className="mt-2">{kind==='role'?'Jogos com +5 ou +2 pontos':'Jogos com pelo menos uma ativação'} por jogador. Só contam jogos com dados disponíveis.{criterion==='RAMBO'&&' Faca: total nos mapas com armas registadas.'}</p>
      {data?.some(s=>s.demo)&&<p className="mt-1 text-[#e2bc79]">Inclui dados de demonstração.</p>}
    </div>
  </aside>;
}
