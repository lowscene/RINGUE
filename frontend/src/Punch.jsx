import React,{useEffect,useState} from 'react';
import './punch.css';
import {ChevronLeft,ChevronRight,RefreshCw,CheckCircle2,ExternalLink} from 'lucide-react';

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const money=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value);
const statuses=['Agendado','Confirmado','Realizado','Cancelado','Aguardando pagamento','Pago'];
const finished=s=>['Realizado','Aguardando pagamento','Pago'].includes(s.status);
const teamOf=s=>s.categoria==='Higienização'?'limpeza':s.operador==='Operador 19'?'op19':s.operador==='Operador 15'?'op15':'outros';
const teams=[{id:'op19',title:'Operador 19'},{id:'op15',title:'Operador 15'},{id:'limpeza',title:'Equipe de limpeza'},{id:'outros',title:'Outras equipes'}];

export default function Punch({api,onOpenClient}){
 const [day,setDay]=useState(today),[filter,setFilter]=useState('todas');
 const shift=delta=>{const date=new Date(day+'T12:00:00');date.setDate(date.getDate()+delta);setDay(`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`)};
 return <div className="punch-page">
   <header className="pageheader"><h1>Punch</h1><p>Acompanhe cada round: equipes, serviços e resultados da operação.</p></header>
   <section className="punch-toolbar"><div className="punch-date"><button aria-label="Dia anterior" onClick={()=>shift(-1)}><ChevronLeft size={20}/></button><label><span>Dia da operação</span><input aria-label="Dia da operação" type="date" value={day} onChange={e=>{if(e.target.value&&e.target.validity.valid)setDay(e.target.value)}}/></label><button aria-label="Próximo dia" onClick={()=>shift(1)}><ChevronRight size={20}/></button><button onClick={()=>setDay(today())}>Hoje</button></div><div className="team-filters" aria-label="Filtrar equipe"><button className={filter==='todas'?'selected':''} aria-pressed={filter==='todas'} onClick={()=>setFilter('todas')}>Todas as equipes</button>{teams.map(t=><button className={filter===t.id?'selected':''} aria-pressed={filter===t.id} onClick={()=>setFilter(t.id)} key={t.id}>{t.title}</button>)}</div></section>
   <PunchBoard key={day} day={day} filter={filter} api={api} onOpenClient={onOpenClient}/>
 </div>
}

function PunchBoard({day,filter,api,onOpenClient}){
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0),[saving,setSaving]=useState({});
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');api('/agenda?data='+encodeURIComponent(day),{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)setItems(data)}).catch(()=>{if(!controller.signal.aborted)setError('Não foi possível carregar este round. Tente novamente.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[day,revision,api]);
 const update=async(service,status)=>{
   if(saving[service.id])return;
   setSaving(prev=>({...prev,[service.id]:true}));setError('');
   try{await api(`/servicos/${service.id}/status?status=${encodeURIComponent(status)}`,{method:'PATCH'});setItems(prev=>prev.map(s=>s.id===service.id?{...s,status}:s))}catch{setError('Não foi possível salvar o status. Tente novamente.')}finally{setSaving(prev=>({...prev,[service.id]:false}))}
 };
 const all=filter==='todas',visible=items.filter(s=>all||teamOf(s)===filter).sort((a,b)=>(a.horario||'99:99').localeCompare(b.horario||'99:99')||a.id-b.id),active=visible.filter(s=>s.status!=='Cancelado'),done=active.filter(finished).length,pending=active.length-done,percent=active.length?Math.round(done/active.length*100):0;
 const dateLabel=new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
 const scope=all?'Todas as equipes':teams.find(t=>t.id===filter)?.title;
 const summary=[['Serviços',visible.length],['Concluídos',done],['Pendentes',pending],['Valor previsto',money(active.reduce((sum,s)=>sum+Number(s.valor||0),0))]];
 return <>
   <div className="punch-overview" aria-label={'Indicadores de '+scope}>{summary.map(([label,value])=><div key={label}><span>{label}</span><strong>{loading?'—':value}</strong></div>)}</div>
   {error&&<div className="punch-error" role="alert">{error} <button onClick={()=>setRevision(n=>n+1)}>Recarregar</button></div>}
   <section className="card punch-table-panel" aria-labelledby="punch-round-title">
     <header className="punch-round-header"><h2 id="punch-round-title">{day===today()?'Round de hoje':'Round de '+new Date(day+'T12:00:00').toLocaleDateString('pt-BR')}</h2><p>{dateLabel}</p><span>{scope}</span></header>
     <div className="punch-table-toolbar"><div><strong>{loading?'Carregando…':`${done} de ${active.length} concluídos`}</strong><span>{visible.filter(s=>s.status==='Cancelado').length} cancelado(s)</span></div><div className="punch-progress"><span>{loading?'—':`${percent}% do round`}</span><progress max="100" value={loading?0:percent} aria-label="Progresso dos serviços"/></div><button className="iconbutton" title="Atualizar serviços" aria-label="Atualizar serviços" disabled={loading||Object.values(saving).some(Boolean)} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={18}/></button></div>
     <div className="punch-table-scroll" tabIndex="0" role="region" aria-label="Tabela de serviços do round"><table className={'punch-table'+(all?' general':' operational')} aria-busy={loading}>
       <caption className="punch-sr-only">Serviços de {dateLabel} · {scope}</caption>
       <thead><tr><th scope="col">Horário</th><th scope="col">Cliente</th>{all&&<th scope="col">Equipe</th>}<th scope="col">Serviço / causa</th><th scope="col">Local</th><th scope="col">Contato</th>{all&&<th scope="col">Valor</th>}<th scope="col">Status / ações</th></tr></thead>
       <tbody>{loading?<tr><td colSpan={all?8:6} className="punch-table-empty">Carregando os serviços do round…</td></tr>:error&&!visible.length?<tr><td colSpan={all?8:6} className="punch-table-empty">Os serviços não puderam ser carregados.</td></tr>:!visible.length?<tr><td colSpan={all?8:6} className="punch-table-empty">Nenhum serviço para {all?'as equipes':'esta equipe'} neste dia.</td></tr>:visible.map(s=><tr key={s.id} className={s.status==='Cancelado'?'is-cancelled':finished(s)?'is-completed':''}>
         <td className="punch-time">{s.horario||'Sem horário'}</td>
         <td><button className="punch-client-link" onClick={()=>onOpenClient(s.cliente_id)}>{s.cliente_nome}<ExternalLink size={13}/></button><small>Nº cliente/contrato {s.numero_contrato||'—'}</small></td>
         {all&&<td><strong className={'punch-team-label '+teamOf(s)}>{teams.find(t=>t.id===teamOf(s))?.title}</strong><small>{s.categoria}</small>{s.categoria==='Higienização'&&<small>Operadores: {s.operador||'Não informados'}</small>}</td>}
         <td><strong>{s.tipo_servico}</strong><span className={'punch-cause'+(s.causa==='Reforço'?' reinforcement':'')}>{s.causa||'Causa não informada'}</span>{!all&&<small>{s.categoria} · {s.operador||'Operadores não informados'}</small>}{s.observacoes&&<p className="punch-row-notes"><b>Obs.:</b> {s.observacoes}</p>}</td>
         <td><span>{s.endereco||'Endereço não informado'}</span>{s.complemento&&<small>{s.complemento}</small>}<small>{[s.bairro,s.cidade].filter(Boolean).join(' · ')}</small></td>
         <td>{s.nome_contato&&<strong>{s.nome_contato}</strong>}{s.telefone?<a className="punch-phone" href={'tel:'+s.telefone.replace(/[^+\d]/g,'')}>{s.telefone}</a>:<small>Telefone não informado</small>}</td>
         {all&&<td className="punch-value">{s.valor!=null?money(s.valor):'Não informado'}</td>}
         <td><div className="punch-row-actions"><span className={'status '+s.status.toLowerCase().replaceAll(' ','-')}>{s.status}</span><select aria-label={'Status do serviço de '+s.cliente_nome} value={s.status} disabled={!!saving[s.id]} onChange={e=>update(s,e.target.value)}>{statuses.map(status=><option key={status}>{status}</option>)}</select>{['Agendado','Confirmado'].includes(s.status)&&<button className="punch-finish" disabled={!!saving[s.id]} onClick={()=>update(s,'Realizado')}><CheckCircle2 size={15}/>{saving[s.id]?'Salvando…':'Concluir serviço'}</button>}</div></td>
       </tr>)}</tbody>
     </table></div>
   </section><p className="punch-footnote">O placar considera realizados, aguardando pagamento e pagos como concluídos. Cancelados ficam fora do progresso e do valor previsto. Use o nome do cliente para abrir o cadastro completo.</p>
 </>
}
