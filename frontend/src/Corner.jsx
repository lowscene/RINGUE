import React,{useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,Users,CalendarDays,CheckCircle2,Clock,AlertCircle,CircleDollarSign} from 'lucide-react';
import './corner.css';

const localToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const iso=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const dateBR=day=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR');
const money=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value||0);

export default function Corner({api,Stat,ContractAlert}){
 const [period,setPeriod]=useState('mes'),[reference,setReference]=useState(localToday),[data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');setData(null);api(`/dashboard?periodo=${period}&referencia=${reference}`,{signal:controller.signal}).then(result=>{if(!controller.signal.aborted)setData(result)}).catch(()=>{if(!controller.signal.aborted)setError('Não foi possível carregar os índices do período. Tente novamente.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[period,reference,revision,api]);
 const move=direction=>{const date=new Date(reference+'T12:00:00');if(period==='semana')date.setDate(date.getDate()+7*direction);else if(period==='mes'){date.setDate(1);date.setMonth(date.getMonth()+direction)}else{date.setMonth(0,1);date.setFullYear(date.getFullYear()+direction)}setReference(iso(date))};
 const anchor=new Date(reference+'T12:00:00'),monday=new Date(anchor);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);const sunday=new Date(monday);sunday.setDate(sunday.getDate()+6);
 const label=period==='semana'?`${dateBR(iso(monday))} a ${dateBR(iso(sunday))}`:period==='mes'?anchor.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):String(anchor.getFullYear());
 const stats=data?[
   [Users,'Clientes',data.clientes],[CalendarDays,'Serviços',data.servicos],[CheckCircle2,'Serviços concluídos',data.realizados],
   [Clock,'Agendados / confirmados',data.agendados],[AlertCircle,'Reforços',data.reforcos],[CircleDollarSign,'Valor previsto',money(data.a_receber+data.recebido),true],
   [CircleDollarSign,'A receber',money(data.a_receber),true],[CircleDollarSign,'Recebido',money(data.recebido),true],[CircleDollarSign,'Ticket médio',money(data.ticket_medio),true]
 ]:[];
 return <div><header className="pageheader"><h1>Corner</h1><p>Leia o placar temporal da empresa, ajuste a estratégia e prepare o próximo round.</p></header>
   <section className="corner-period" aria-label="Selecionar período dos indicadores"><div className="corner-period-tabs">{[['semana','Semana'],['mes','Mês'],['ano','Ano']].map(([key,title])=><button key={key} aria-pressed={period===key} className={period===key?'selected':''} onClick={()=>setPeriod(key)}>{title}</button>)}</div><div className="corner-period-navigation"><button aria-label="Período anterior" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><strong aria-live="polite">{label}</strong><button aria-label="Próximo período" onClick={()=>move(1)}><ChevronRight size={20}/></button></div></section>
   {loading?<div className="loading">Carregando o placar do período…</div>:error?<div className="corner-error" role="alert">{error} <button onClick={()=>setRevision(n=>n+1)}>Tentar novamente</button></div>:data&&<><section className="stats-grid" aria-label="Indicadores do período">{stats.map(([Icon,label,value,isMoney])=><Stat key={label} icon={<Icon size={20}/>} label={label} value={value} money={isMoney}/>)}</section><ContractAlert info={data.contratos_vencendo} period/></>}
 </div>
}
