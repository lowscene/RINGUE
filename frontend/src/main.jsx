import React,{useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Search,Plus,CalendarDays,FileText,ArrowLeft,Trash2,Edit3,RefreshCw,Users,Clock,CheckCircle2,CircleDollarSign,AlertCircle,UsersRound,Phone,ChevronLeft,ChevronRight} from 'lucide-react';
import './style.css';
import Punch from './Punch';
import Corner from './Corner';
import './typography.css';
import './ring.css';

// Antes fixo em "http://localhost:8000/api", o que só funcionava quando o
// navegador estava na mesma máquina do Docker. Agora usa o mesmo host que foi
// digitado na barra de endereço (funciona em rede local, IP do servidor ou
// domínio), mantendo a porta 8000 do backend. Pode ser sobrescrito em build
// definindo VITE_API_URL.
const API = import.meta.env.VITE_API_URL || `${window.location.protocol}//${window.location.hostname}:8000/api`;
const services={
  "Dedetização":["Desinsetização","Desbaratização","Desratização","Descupinização"],
  "Higienização":["Limpeza de cisterna","Limpeza de caixa d'água","Limpeza de caixa de gordura","Desentupimento"]
};
const contractServices={"Higienização":["Caixa d'água","Cisterna","Caixa de gordura","Desentupimento"],"Dedetização":["Barata","Rato","Traça","Aranha","Pulga/carrapato","Cupim/broca"]};
const menu=[['dashboard','Corner'],['clientes','Torcida'],['agenda','Rounds'],['punch','Punch']];
const api=async(path,opt={})=>{const r=await fetch(API+path,opt);if(!r.ok)throw new Error(await r.text());return r.json()};
const money=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v||0));
const dateBR=d=>new Date(d+'T12:00').toLocaleDateString('pt-BR');

function App(){
 const [page,setPage]=useState('dashboard'),[q,setQ]=useState(''),[letter,setLetter]=useState(''),[clients,setClients]=useState([]),[selected,setSelected]=useState(null),[modal,setModal]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[msg,setMsg]=useState(''),[total,setTotal]=useState(0),[counts,setCounts]=useState({});
 const cursor=useRef(0),request=useRef(0),busy=useRef(false);
 const load=async(reset=false)=>{
   if(busy.current&&!reset)return;
   const token=reset?++request.current:request.current;
   const offset=reset?0:cursor.current;
   busy.current=true;setLoading(true);setError('');
   try{
     const params=new URLSearchParams({q,letter,limit:'50',offset:String(offset)});
     const d=await api('/clientes?'+params);
     if(token!==request.current)return;
     cursor.current=offset+d.items.length;
     setClients(prev=>reset?d.items:[...prev,...d.items]);setTotal(d.total);
   }catch(e){if(token===request.current)setError('Não foi possível carregar os clientes. Tente novamente.');}
   finally{if(token===request.current){busy.current=false;setLoading(false)}}
 };
 useEffect(()=>{if(page!=='clientes')return;cursor.current=0;setClients([]);setTotal(0);const timer=setTimeout(()=>load(true),q?300:0);return()=>{clearTimeout(timer);request.current++;busy.current=false}},[q,letter,page]);
 useEffect(()=>{if(page!=='clientes')return;let active=true;api('/clientes/letras').then(d=>{if(active)setCounts(d.counts)}).catch(()=>{});return()=>{active=false}},[page]);
 const open=async id=>setSelected(await api('/clientes/'+id));
 const deleteClient=async()=>{if(!confirm('Excluir este cliente e o histórico de serviços?'))return;await api('/clientes/'+selected.cliente.id,{method:'DELETE'});setSelected(null);load()};
 const go=p=>{setSelected(null);setModal(null);setPage(p)};
 return <div className="app">
   <aside className="ring-side">
     <div className="ring-frame" aria-hidden="true">
       <span className="rope-set top"><i/><i/></span>
       <span className="rope-set right"><i/><i/></span>
       <span className="rope-set bottom"><i/><i/></span>
     </div>
     <div className="ring-content">
       <div className="ring-brand"><span className="ring-label">RINGUE</span></div>
       <nav className="ring-nav" aria-label="Menu principal" style={{display:'contents'}}>
         {menu.map(([id,label])=><button key={id} className={'ring-item'+(page===id?' active':'')} aria-current={page===id?'page':undefined} title={label} aria-label={label} onClick={()=>go(id)}><span className="ring-initial">{label[0]}</span><span className="ring-label">{label.slice(1)}</span></button>)}
       </nav>
     </div>
   </aside>
   <main>
     {msg&&<div className="toast">{msg}<button onClick={()=>setMsg('')}>×</button></div>}
     {page==='dashboard'&&<Dashboard onOpenClient={id=>{setPage('clientes');open(id)}}/>}
     {page==='clientes'&&!selected&&<ClientsPage q={q} setQ={setQ} clients={clients} loading={loading} total={total} letter={letter} setLetter={setLetter} counts={counts} error={error} onMore={()=>load(false)} onOpen={open} onNew={()=>setModal('new')} />}
     {page==='agenda'&&<AgendaPage />}
     {page==='punch'&&<Punch api={api} onOpenClient={id=>{setPage('clientes');open(id)}}/>}
     {page==='clientes'&&selected&&<ClientView data={selected} onBack={()=>setSelected(null)} onRefresh={()=>open(selected.cliente.id)} onSchedule={()=>setModal('schedule')} onContract={()=>setModal('contract')} onDelete={deleteClient} onEdit={()=>setModal('edit')} />}
   </main>
   {modal==='new'&&<ClientModal title="Novo cliente" onClose={()=>setModal(null)} onSave={async d=>{await api('/clientes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});setModal(null);load()}}/>}
   {modal==='edit'&&<ClientModal title="Editar cliente" initial={selected.cliente} onClose={()=>setModal(null)} onSave={async d=>{await api('/clientes/'+selected.cliente.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});setModal(null);open(selected.cliente.id)}}/>}
   {modal==='schedule'&&<ScheduleModal cliente={selected.cliente} onClose={()=>setModal(null)} onSave={async d=>{await api('/clientes/'+selected.cliente.id+'/servicos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});setModal(null);open(selected.cliente.id)}}/>}
   {modal==='contract'&&<ContractModal initial={selected.contrato} cliente={selected.cliente} onClose={()=>setModal(null)} onSave={async d=>{await api('/clientes/'+selected.cliente.id+'/contrato',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});await open(selected.cliente.id);setModal(null)}}/>}
 </div>
}

function ClientsPage({q,setQ,clients,loading,total,letter,setLetter,counts,error,onMore,onOpen,onNew}){
 const sentinel=useRef(null);
 useEffect(()=>{
   if(!sentinel.current||loading||clients.length>=total||!clients.length)return;
   const observer=new IntersectionObserver(entries=>{if(entries[0].isIntersecting)onMore()},{rootMargin:'280px'});
   observer.observe(sentinel.current);return()=>observer.disconnect();
 },[clients.length,total,loading,onMore]);
 return <div>
   <PageHeader title="Torcida" subtitle="Quem está com a gente em cada round. Encontre e cuide dos seus clientes."/>
   <div className="toolbar"><div className="search"><Search size={19}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Pesquisar nome, CNPJ, contrato, telefone..." aria-label="Pesquisar clientes"/></div><button className="primary" onClick={onNew}><Plus size={18}/> Novo cliente</button></div>
   <div className="alphabet" aria-label="Filtrar clientes por inicial"><button className={!letter?'selected':''} onClick={()=>setLetter('')}>Todos</button>{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l=><button key={l} className={letter===l?'selected':''} onClick={()=>setLetter(l)} title={`${(counts[l]||0).toLocaleString('pt-BR')} clientes`} aria-pressed={letter===l}>{l}</button>)}</div>
   <section className="card"><div className="cardhead"><b>{letter?`Clientes · ${letter}`:'Clientes · A–Z'}</b><span>{total.toLocaleString('pt-BR')} encontrados</span></div>
   <div className="list">{clients.map(c=><button className="clientrow" key={c.id} onClick={()=>onOpen(c.id)}><div className="avatar">{(c.nome||'?')[0]}</div><div><strong>{c.nome}</strong><small>{[c.numero_contrato&&`Cliente/contrato ${c.numero_contrato}`,c.tipo_estabelecimento,c.telefone,c.bairro].filter(Boolean).join(' · ')}</small></div><span>›</span></button>)}{!clients.length&&!loading&&!error&&<div className="empty">Nenhum cliente encontrado.</div>}</div>
   {error&&<div className="client-load-status" role="alert">{error} <button onClick={onMore}>Tentar novamente</button></div>}
   {loading&&<div className="client-load-status">Carregando clientes...</div>}
   <div ref={sentinel} className="client-load-status">{!loading&&clients.length>0&&<span>Exibindo {clients.length.toLocaleString('pt-BR')} de {total.toLocaleString('pt-BR')} clientes{clients.length<total&&<> · <button onClick={onMore}>Carregar mais</button></>}</span>}</div>
   </section>
 </div>
}

function PageHeader({title,subtitle}){return <header className="pageheader"><h1>{title}</h1><p>{subtitle}</p></header>}

function Dashboard(){return <Corner api={api} Stat={Stat} ContractAlert={ContractAlert}/>}
function OperatorEditor({service,onSaved}){
 const [value,setValue]=useState(service.operador||'');
 const [saving,setSaving]=useState(false);
 useEffect(()=>setValue(service.operador||''),[service.operador]);
 const save=async e=>{e.stopPropagation();if(!value.trim())return;setSaving(true);try{await api('/servicos/'+service.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({operador:value.trim()})});await onSaved()}finally{setSaving(false)}};
 return <div className="operator-editor" onClick={e=>e.stopPropagation()}><span>Operadores</span><input value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')save(e)}} onBlur={save} disabled={saving} title="Edite caso algum funcionário falte"/></div>
}
function Stat({icon,label,value,money}){return <div className="stat-card card">{icon&&<div className="stat-icon">{icon}</div>}<div><span>{label}</span><strong className={money?'money':''}>{value}</strong></div></div>}

function ContractAlert({info,period=false}){
 const total=info?.total||0,itens=info?.itens||[];
 return <section className="contract-alert card">
   <div className="contract-alert-count">
     <AlertCircle size={22}/>
     <div><strong>{total}</strong><span>contrato{total===1?'':'s'} {period?'com vencimento no período':'perto de vencer'}</span></div>
   </div>
   <div className="contract-alert-divider"></div>
   <div className="contract-alert-scroll">
     {itens.map(it=><ContractPill key={it.contrato_id?'contrato-'+it.contrato_id:'servico-'+it.servico_id} item={it}/>)}
     {!itens.length&&<div className="contract-alert-empty">{period?'Nenhum contrato com vencimento no período.':'Nenhum contrato próximo do vencimento.'}</div>}
   </div>
 </section>
}

function ContractPill({item}){
 const [open,setOpen]=useState(false);
 return <button className={'contract-pill'+(open?' flipped':'')} onClick={()=>setOpen(o=>!o)} title="Clique para ver telefone e contato">
   {!open?<>
     <strong>{item.cliente_nome}</strong>
     <small>{item.tipo_contrato} · vence em {dateBR(item.data_vencimento)}</small>
   </>:<>
     <strong><Phone size={13}/> {item.telefone}</strong>
     <small>{item.nome_contato||'Contato não informado'}</small>
   </>}
 </button>
}

function ClientView({data,onBack,onRefresh,onSchedule,onContract,onDelete,onEdit}){const c=data.cliente;return <div>
 <button className="back" onClick={onBack}><ArrowLeft size={17}/> Voltar</button>
 <div className="profile card">
   <div className="avatar big">{(c.nome||'?')[0]}</div>
   <div className="profileinfo"><h2>{c.nome}</h2><p>{c.tipo_estabelecimento||'Cliente'} · Nº cliente/contrato {c.numero_contrato}</p><p>{c.endereco}{c.bairro?' · '+c.bairro:''}</p><p>{c.telefone}{c.email?' · '+c.email:''}</p></div>
   <div className="actions"><button onClick={onEdit}><Edit3 size={17}/> Editar</button><button className="danger" onClick={onDelete}><Trash2 size={17}/> Excluir</button></div>
 </div>
 <section className="client-details card"><div className="cardhead"><b>Dados cadastrais</b><span>Informações do cliente</span></div><div className="details-grid">
   <Detail label="Nº cliente/contrato" value={c.numero_contrato}/><Detail label="Nome" value={c.nome}/><Detail label="Tipo de estabelecimento" value={c.tipo_estabelecimento}/>
   <Detail label="Data do cadastro" value={c.data_cadastro?dateBR(c.data_cadastro):'—'}/><Detail label="Razão social" value={c.razao_social}/><Detail label="CNPJ" value={c.cnpj}/>
   <Detail label="Inscrição estadual" value={c.inscricao_estadual}/><Detail label="Nome do contato" value={c.nome_contato}/><Detail label="Endereço" value={c.endereco}/>
   <Detail label="Bairro" value={c.bairro}/><Detail label="Cidade" value={clientCity(c)}/><Detail label="Complemento" value={c.complemento}/><Detail label="E-mail" value={c.email}/><Detail label="Telefone" value={c.telefone}/>
 </div></section>
 {c.dados_legados&&<LegacyDetails value={c.dados_legados}/>}
 <div className="macro"><button onClick={onSchedule}><CalendarDays/><b>AGENDAR SERVIÇO</b><span>Defina data, horário e tipo de serviço</span></button><button onClick={onContract}><FileText/><b>CRIAR/ATUALIZAR CONTRATO</b><span>Selecione os serviços e o prazo de 3 ou 6 meses</span></button><button onClick={()=>data.servicos[0]?window.open(`${API}/clientes/${c.id}/documento?servico_id=${data.servicos[0].id}&tipo=ordem`,'_blank'):alert('Agende um serviço primeiro.')}><FileText/><b>IMPRIMIR DOCUMENTOS</b><span>Ordem de serviço e comprovante em PDF</span></button></div>
 {data.contrato&&<section className="card contract-details"><h3>Contrato do cliente</h3><p>{data.contrato.periodo_meses} meses · Início: {dateBR(data.contrato.data_inicio)} · Vencimento: {dateBR(data.contrato.data_vencimento)}</p>{Object.entries(data.contrato.servicos).map(([categoria,tipos])=><p key={categoria}><strong>{categoria}:</strong> {tipos.join(', ')}</p>)}</section>}
 <ServiceCauses services={data.servicos}/>
 <section className="card"><div className="cardhead"><b>Histórico de serviços</b><button onClick={onRefresh}><RefreshCw size={16}/></button></div>{data.servicos.length?data.servicos.map(s=><div className="service" key={s.id}><div><strong>{s.tipo_servico}</strong><small>Causa: {s.causa||'Não informada (histórico)'}</small><small>{s.categoria}{s.operador?' · '+s.operador:''} · {dateBR(s.data_agendamento)} {s.horario||''}</small>{s.tipo_contrato&&s.tipo_contrato!=='Avulso'&&<em className="contract-tag">Contrato {s.tipo_contrato}{s.data_vencimento?' · vence em '+dateBR(s.data_vencimento):''}</em>}</div><select value={s.status} onChange={async e=>{await api(`/servicos/${s.id}/status?status=${encodeURIComponent(e.target.value)}`,{method:'PATCH'});onRefresh()}}><option>Agendado</option><option>Confirmado</option><option>Realizado</option><option>Cancelado</option><option>Aguardando pagamento</option><option>Pago</option></select><button title="Imprimir" onClick={()=>window.open(`${API}/clientes/${c.id}/documento?servico_id=${s.id}&tipo=ordem`,'_blank')}><FileText size={17}/></button>{s.status==='Agendado'&&<button title="Apagar serviço agendado" aria-label="Apagar serviço agendado" onClick={async()=>{if(!confirm('Apagar este serviço agendado?'))return;try{await api(`/servicos/${s.id}`,{method:'DELETE'});await onRefresh()}catch{alert('Não foi possível apagar o serviço. Atualize o histórico e tente novamente.')}}}><Trash2 size={17}/></button>}</div>):<div className="empty">Nenhum serviço cadastrado.</div>}</section>
 </div>}
function clientCity(client){
 if(client.cidade!=null)return client.cidade;
 try{const fields=JSON.parse(client.dados_legados||'{}');return Object.entries(fields).find(([key,value])=>key.trim().toLocaleLowerCase('pt-BR')==='cidade'&&value&&String(value).trim())?.[1]||''}catch{return ''}
}
function LegacyDetails({value}){
 let fields={};try{fields=JSON.parse(value||'{}')}catch{return null}
 const items=Object.entries(fields).filter(([k,v])=>!['cidade','est.'].includes(k.trim().toLocaleLowerCase('pt-BR'))&&v&&String(v).trim());
 return items.length?<details className="legacy-panel card"><summary>Informações adicionais <span>{items.length} campos adicionais</span></summary><div className="details-grid">{items.map(([k,v])=><Detail key={k} label={k} value={v}/>)}</div></details>:null;
}
function Detail({label,value}){return <div className="detail-item"><span>{label}</span><strong>{value||'—'}</strong></div>}

function ClientModal({title,initial={},onClose,onSave}){const [d,setD]=useState({
 numero_contrato:initial.numero_contrato||'',
 nome:initial.nome||'',tipo_estabelecimento:initial.tipo_estabelecimento||'',data_cadastro:initial.data_cadastro?dateBR(initial.data_cadastro):'',
 razao_social:initial.razao_social||'',cnpj:initial.cnpj||'',inscricao_estadual:initial.inscricao_estadual||'',nome_contato:initial.nome_contato||'',
 endereco:initial.endereco||'',bairro:initial.bairro||'',cidade:clientCity(initial),complemento:initial.complemento||'',email:initial.email||'',telefone:initial.telefone||''
});
 const set=(k,v)=>setD(x=>({...x,[k]:v}));
 const save=()=>{const payload={...d,data_cadastro:d.data_cadastro?dateBRToISO(d.data_cadastro):null};if(!payload.nome||!payload.endereco||!payload.telefone){alert('Nome, endereço e telefone são obrigatórios.');return}onSave(payload)};
 return <Modal title={title} onClose={onClose}><div className="grid2">
 <FormRow label="Nº cliente/contrato"><input value={initial.numero_contrato||'Gerado automaticamente ao salvar'} readOnly/></FormRow>
 <FormRow label="Nome"><input value={d.nome} onChange={e=>set('nome',e.target.value)}/></FormRow>
 <FormRow label="Tipo de estabelecimento"><input value={d.tipo_estabelecimento} onChange={e=>set('tipo_estabelecimento',e.target.value)}/></FormRow>
 <FormRow label="Data do cadastro"><input inputMode="numeric" placeholder="DD/MM/AAAA" maxLength="10" value={d.data_cadastro} onChange={e=>set('data_cadastro',formatDateBR(e.target.value))}/></FormRow>
 <FormRow label="Razão social"><input value={d.razao_social} onChange={e=>set('razao_social',e.target.value)}/></FormRow>
 <FormRow label="CNPJ"><input inputMode="numeric" placeholder="XX.XXX.XXX/0001-XX" maxLength="18" value={d.cnpj} onChange={e=>set('cnpj',formatCNPJ(e.target.value))}/></FormRow>
 <FormRow label="Inscrição estadual"><input inputMode="numeric" placeholder="XX.XXX.XX-X" maxLength="10" value={d.inscricao_estadual} onChange={e=>set('inscricao_estadual',formatIE(e.target.value))}/></FormRow>
 <FormRow label="Nome do contato"><input value={d.nome_contato} onChange={e=>set('nome_contato',e.target.value)}/></FormRow>
 <FormRow label="Telefone"><input value={d.telefone} onChange={e=>set('telefone',e.target.value)}/></FormRow>
 <FormRow label="E-mail"><input type="email" value={d.email} onChange={e=>set('email',e.target.value)}/></FormRow>
 <FormRow label="Bairro"><input value={d.bairro} onChange={e=>set('bairro',e.target.value)}/></FormRow>
 <FormRow label="Cidade"><input maxLength="120" value={d.cidade} onChange={e=>set('cidade',e.target.value)}/></FormRow>
 <FormRow label="Endereço"><input value={d.endereco} onChange={e=>set('endereco',e.target.value)}/></FormRow>
 <FormRow label="Complemento"><input value={d.complemento} onChange={e=>set('complemento',e.target.value)}/></FormRow>
 </div><ModalActions onClose={onClose} onSave={save}/></Modal>}

function formatCNPJ(value){
 const digits=value.replace(/\D/g,'').slice(0,14);
 let out=digits;
 if(digits.length>2) out=digits.slice(0,2)+'.'+digits.slice(2);
 if(digits.length>5) out=digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5);
 if(digits.length>8) out=digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5,8)+'/'+digits.slice(8);
 if(digits.length>12) out=digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5,8)+'/'+digits.slice(8,12)+'-'+digits.slice(12);
 return out;
}
function formatIE(value){
 const digits=value.replace(/\D/g,'').slice(0,9);
 if(digits.length<=2)return digits;
 if(digits.length<=5)return digits.slice(0,2)+'.'+digits.slice(2);
 if(digits.length<=7)return digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5);
 return digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5,7)+'-'+digits.slice(7);
}
function formatDateBR(value){
 const digits=value.replace(/\D/g,'').slice(0,8);
 if(digits.length<=2)return digits;
 if(digits.length<=4)return digits.slice(0,2)+'/'+digits.slice(2);
 return digits.slice(0,2)+'/'+digits.slice(2,4)+'/'+digits.slice(4);
}
function dateBRToISO(value){
 const [day,month,year]=value.split('/');
 if(!day||!month||!year||year.length!==4)return '';
 return `${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
}
function formatMoneyInput(value){
 const digits=value.replace(/\D/g,'');
 if(!digits)return '';
 const cents=Number(digits)/100;
 return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents);
}
function moneyInputToNumber(value){
 const digits=value.replace(/\D/g,'');
 return digits?Number(digits)/100:null;
}
function ServiceCauses({services}){
 const valid=services.filter(s=>s.status!=='Cancelado'&&s.causa),reinforcements=valid.filter(s=>s.causa==='Reforço').length;
 return <section className="card contract-details"><h3>Causas dos serviços</h3><p>{reinforcements} reforço(s) · {valid.length-reinforcements} de contrato · {valid.length?Math.round(reinforcements/valid.length*100):0}% de reforços</p><small>Considera serviços com causa informada, exceto cancelados. O percentual indica retornos de reforço; o prejuízo depende dos custos de cada atendimento.</small></section>
}
function ContractModal({initial,cliente,onClose,onSave}){
 const [selected,setSelected]=useState(initial?.servicos||{}),[start,setStart]=useState(initial?.data_inicio||new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)),[period,setPeriod]=useState(initial?.periodo_meses||3),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const toggleCategory=category=>setSelected(prev=>{const next={...prev};if(category in next)delete next[category];else next[category]=[];return next});
 const toggleService=(category,type)=>setSelected(prev=>({...prev,[category]:prev[category].includes(type)?prev[category].filter(x=>x!==type):[...prev[category],type]}));
 const save=async()=>{
   if(saving)return;
   if(!start||!Object.keys(selected).length||Object.values(selected).some(types=>!types.length)){setError('Informe o início e selecione pelo menos um serviço em cada categoria marcada.');return}
   setSaving(true);setError('');
   try{await onSave({servicos:selected,data_inicio:start,periodo_meses:Number(period)})}catch{setError('Não foi possível salvar o contrato. Tente novamente.')}finally{setSaving(false)}
 };
 return <Modal title={'Criar/atualizar contrato — '+cliente.nome} onClose={onClose}><p>Selecione as categorias e, em seguida, os serviços cobertos pelo contrato.</p>
   {Object.entries(contractServices).map(([category,types])=><fieldset className="contract-category" key={category}><legend><label><input type="checkbox" checked={category in selected} onChange={()=>toggleCategory(category)}/> {category}</label></legend>{category in selected&&<div className="contract-options">{types.map(type=><label key={type}><input type="checkbox" checked={selected[category].includes(type)} onChange={()=>toggleService(category,type)}/> {type}</label>)}</div>}</fieldset>)}
   <div className="grid2"><FormRow label="Início do contrato"><input type="date" required value={start} onChange={e=>setStart(e.target.value)}/></FormRow><FormRow label="Duração do contrato"><select value={period} onChange={e=>setPeriod(e.target.value)}><option value="3">3 meses</option><option value="6">6 meses</option></select></FormRow></div>
   {error&&<p role="alert">{error}</p>}<div className="modal-actions"><button disabled={saving} onClick={onClose}>Cancelar</button><button className="primary" disabled={saving} onClick={save}>{saving?'Salvando...':'Salvar contrato'}</button></div>
 </Modal>
}
function ScheduleModal({cliente,onClose,onSave}){
 const [cat,setCat]=useState('Dedetização'),[tipo,setTipo]=useState(services.Dedetização[0]),[data,setData]=useState(''),[horario,setHorario]=useState(''),[operador,setOperador]=useState('Operador 19'),[obs,setObs]=useState(''),[valor,setValor]=useState(''),[causa,setCausa]=useState('Contrato'),[operadores,setOperadores]=useState('');
 useEffect(()=>{setTipo(services[cat][0]);if(cat==='Higienização'){setOperador('');setOperadores('')}else{setOperador('Operador 19');setOperadores('')}},[cat]);
 const save=()=>{
   const dataISO=dateBRToISO(data);
   if(!dataISO){alert('Informe uma data válida no formato DD/MM/AAAA.');return}
   onSave({categoria:cat,tipo_servico:tipo,data_agendamento:dataISO,horario:horario||null,operador:cat==='Dedetização'?operador:operadores.trim(),status:'Agendado',valor:moneyInputToNumber(valor),observacoes:obs||null,causa});
 };
 return <Modal title={'Agendar serviço — '+cliente.nome} onClose={onClose}><div className="grid2">
   <FormRow label="Categoria"><select value={cat} onChange={e=>setCat(e.target.value)}><option>Dedetização</option><option>Higienização</option></select></FormRow>
   <FormRow label="Serviço"><select value={tipo} onChange={e=>setTipo(e.target.value)}>{services[cat].map(x=><option key={x}>{x}</option>)}</select></FormRow>
   <FormRow label="Data"><input type="text" inputMode="numeric" placeholder="DD/MM/AAAA" maxLength="10" value={data} onChange={e=>setData(formatDateBR(e.target.value))}/></FormRow>
   <FormRow label="Horário"><input type="text" inputMode="numeric" placeholder="HH:MM" maxLength="5" value={horario} onChange={e=>setHorario(e.target.value.replace(/\D/g,'').slice(0,4).replace(/(\d{2})(\d)/,'$1:$2'))}/></FormRow>
   {cat==='Dedetização'&&<FormRow label="Operador"><select value={operador} onChange={e=>setOperador(e.target.value)}><option>Operador 19</option><option>Operador 15</option></select></FormRow>}
   {cat==='Higienização'&&<FormRow label="Operadores"><input value={operadores} onChange={e=>setOperadores(e.target.value)} placeholder="Ex.: 15, 18, 22"/></FormRow>}
   <FormRow label="Valor"><input type="text" inputMode="numeric" placeholder="R$ 0,00" value={valor} onChange={e=>setValor(formatMoneyInput(e.target.value))}/></FormRow>
   <FormRow label="Causa"><select value={causa} onChange={e=>setCausa(e.target.value)}><option>Contrato</option><option>Reforço</option></select></FormRow>
 </div><FormRow label="Observações"><textarea value={obs} onChange={e=>setObs(e.target.value)} /></FormRow><ModalActions onClose={onClose} onSave={save}/></Modal>
}
function AgendaPage(){
 const [items,setItems]=useState([]),[month,setMonth]=useState(new Date(new Date().getFullYear(),new Date().getMonth(),1)),[team,setTeam]=useState('Todas'),[selectedDay,setSelectedDay]=useState(null),[loading,setLoading]=useState(true);
 const load=async()=>{setLoading(true);try{setItems(await api('/agenda'))}finally{setLoading(false)}};
 useEffect(()=>{load()},[]);
 const teams=['Todas','Operador 19','Operador 15','Equipe de limpeza'];
 const filtered=items.filter(s=>{const d=new Date(s.data_agendamento+'T12:00'); const sameMonth=d.getFullYear()===month.getFullYear()&&d.getMonth()===month.getMonth(); const t=s.categoria==='Higienização'?'Equipe de limpeza':s.operador; return sameMonth&&(team==='Todas'||t===team)});
 const year=month.getFullYear(), mon=month.getMonth();
 const first=new Date(year,mon,1); const daysIn=new Date(year,mon+1,0).getDate(); const offset=(first.getDay()+6)%7;
 const cells=[]; for(let i=0;i<offset;i++)cells.push(null); for(let d=1;d<=daysIn;d++)cells.push(d); while(cells.length%7)cells.push(null);
 const keyDate=d=>`${year}-${String(mon+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
 const byDay=d=>filtered.filter(s=>s.data_agendamento===keyDate(d)).sort((a,b)=>(a.horario||'99:99').localeCompare(b.horario||'99:99'));
 const selectedItems=selectedDay?byDay(selectedDay):[];
 const monthLabel=month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
 const prev=()=>setMonth(new Date(year,mon-1,1)),next=()=>setMonth(new Date(year,mon+1,1)),today=()=>{const n=new Date();setMonth(new Date(n.getFullYear(),n.getMonth(),1));setSelectedDay(n.getDate())};
 const teamLabel=s=>s.categoria==='Higienização'?`Op. ${s.operador||'—'}`:s.operador?.replace('Operador ','Op. ')||'—';
 const teamClass=s=>s.categoria==='Higienização'?'clean':s.operador==='Operador 19'?'op1':'op2';
 return <div className="agenda-page">
   <PageHeader title="Rounds" subtitle="Monte a escala dos próximos rounds e mantenha cada equipe pronta para entrar em ação."/>
   <section className="agenda-toolbar card">
     <div className="month-nav"><button onClick={prev}>‹</button><div><strong>{monthLabel.charAt(0).toUpperCase()+monthLabel.slice(1)}</strong><small>{filtered.length} serviço(s) neste mês</small></div><button onClick={next}>›</button><button className="today-btn" onClick={today}>Hoje</button></div>
     <div className="team-filters">{teams.map(t=><button key={t} className={team===t?'selected':''} onClick={()=>setTeam(t)}>{t}</button>)}<button className="refresh-agenda" onClick={load}><RefreshCw size={16}/></button></div>
   </section>
   <section className="team-summary">
     {[['Operador 19','op1'],['Operador 15','op2'],['Equipe de limpeza','clean']].map(([name,cls])=>{const count=filtered.filter(s=>(s.categoria==='Higienização'?'Equipe de limpeza':s.operador)===name).length;return <div className={'team-summary-card '+cls} key={name}><span></span><div><strong>{name}</strong><small>{count} serviço(s) no mês</small></div></div>})}
   </section>
   {loading?<div className="loading">Carregando agenda...</div>:<>
   <section className="calendar card">
     <div className="weekdays">{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(x=><div key={x}>{x}</div>)}</div>
     <div className="calendar-grid">{cells.map((d,i)=>{const list=d?byDay(d):[];const isToday=d&&new Date().getFullYear()===year&&new Date().getMonth()===mon&&new Date().getDate()===d;return <button key={i} disabled={!d} className={'day-cell '+(d?'':'blank')+(isToday?' today':'')+(selectedDay===d?' chosen':'')} onClick={()=>d&&setSelectedDay(d)}><div className="day-number">{d||''}{isToday&&<span>Hoje</span>}</div><div className="day-services">{list.slice(0,4).map(s=><div key={s.id} className={'mini-service '+teamClass(s)}><b>{s.horario||'—'}</b><span>{s.cliente_nome}</span><em>{teamLabel(s)}</em></div>)}{list.length>4&&<small className="more">+{list.length-4} serviços</small>}{d&&!list.length&&<span className="free-day">Livre</span>}</div></button>})}</div>
   </section>
   <section className="agenda-detail card">
     <div className="cardhead"><div><b>{selectedDay?`${String(selectedDay).padStart(2,'0')}/${String(mon+1).padStart(2,'0')}/${year}`:'Selecione um dia'}</b><span>{selectedDay?`${selectedItems.length} serviço(s) programado(s)`:'Clique em um dia para ver os detalhes'}</span></div></div>
     {selectedDay&&selectedItems.length?selectedItems.map(s=><div className="agenda-detail-row" key={s.id}><div className="detail-time">{s.horario||'—'}</div><div className={'team-dot '+teamClass(s)}></div><div className="detail-main"><strong>{s.cliente_nome}</strong><small>{s.tipo_servico} · {s.endereco}</small></div><div className="detail-team">{s.categoria==='Higienização'?'Equipe de limpeza':s.operador}</div><em className={'status '+s.status.toLowerCase().replaceAll(' ','-')}>{s.status}</em></div>):selectedDay?<div className="empty compact">Nenhum serviço programado para este dia.</div>:<div className="empty compact">Escolha uma data no calendário.</div>}
   </section></>}
 </div>
}
function FormRow({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Modal({title,onClose,children}){return <div className="overlay"><div className="modal"><div className="modalhead"><h3>{title}</h3><button onClick={onClose}>×</button></div>{children}</div></div>}
function ModalActions({onClose,onSave}){return <div className="modalactions"><button onClick={onClose}>Cancelar</button><button className="primary" onClick={onSave}>Salvar</button></div>}
createRoot(document.getElementById('root')).render(<App/>);
