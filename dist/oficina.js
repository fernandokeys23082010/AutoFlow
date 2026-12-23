let sessionToken='',revision=0,queue=Promise.resolve(),conflict=false
const connected=!!(SUPA.url&&SUPA.key)
const sessionKey='garageos.auth.'+SUPA.url
let authState=null,authStore=null
function readSession(store){
 try{return JSON.parse(store.getItem(sessionKey))}catch{return null}
}
function useSession(data,store,group){
 authState={access_token:data.access_token,refresh_token:data.refresh_token,expires:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600),group}
 sessionToken=data.access_token
 authStore=store
 store.setItem(sessionKey,JSON.stringify(authState))
}
function forgetSession(){
 if(authStore&&readSession(authStore)?.group===authState?.group)authStore.removeItem(sessionKey)
 authStore=null;authState=null;sessionToken=''
}
async function renewSession(rejected){
 const refresh=async()=>{
  const saved=readSession(authStore)
  if(!saved||saved.group!==authState?.group)throw Error('Sessão encerrada')
  authState=saved;sessionToken=saved.access_token
  if(saved.expires>Date.now()/1000+60&&rejected!==sessionToken)return
  const data=await api('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:saved.refresh_token})
  if(readSession(authStore)?.group!==saved.group)throw Error('Sessão encerrada')
  useSession(data,authStore,saved.group)
 }
 return navigator.locks? navigator.locks.request(sessionKey,refresh):refresh()
}
async function signOut(){
 await queue
 if(conflict)return
 const token=sessionToken
 forgetSession()
 try{await fetch(SUPA.url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:SUPA.key,Authorization:'Bearer '+token},signal:AbortSignal.timeout(4000)})}catch{}
 location.reload()
}
window.addEventListener('storage',e=>{
 if(authState&&e.storageArea===authStore&&(!e.key||e.key===sessionKey)&&readSession(authStore)?.group!==authState.group)location.reload()
})
async function api(path,method='GET',body,retry=true){
 const rest=path.startsWith('/rest/')
 if(rest&&authState)await renewSession()
 const sent=sessionToken
 let r=await fetch(SUPA.url+path,{method,headers:{apikey:SUPA.key,...(rest&&sessionToken?{Authorization:'Bearer '+sessionToken}:{}),'Content-Type':'application/json',Prefer:'return=representation'},body:body?JSON.stringify(body):undefined})
 if(rest&&retry&&r.status===401&&authState){
  await renewSession(sent)
  return api(path,method,body,false)
 }
 if(!r.ok){
 const info=await r.json().catch(()=>({}))
 throw Object.assign(new Error('Falha de acesso'),{code:info.error_code||info.code,status:r.status})
 }
 return r.json()
}
function save(profile){
 if(!connected){if(profile)db.printProfile=profile;localStorage.setItem('oficina-v1',JSON.stringify(db));return}
 const dados=structuredClone(db)
 queue=queue.then(async()=>{if(conflict)return
 let rows=await api('/rest/v1/oficina_dados'+(revision?'?revisao=eq.'+revision:''),revision?'PATCH':'POST',{dados,revisao:revision+1,...(profile?{impressao:profile}:{})})
 if(!rows.length)throw Error()
 revision=rows[0].revisao
 }).catch(()=>{conflict=true;document.querySelector('#app').inert=true;modal('Alterações não sincronizadas','<p>A sessão expirou, houve falha de rede ou outra tela alterou os dados. Salve uma cópia antes de recarregar.</p>'+button('Baixar cópia','backup()')+button('Recarregar','location.reload()','secondary'));$('.close').remove();$('#modal').onclick=null})
}
function backup(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='oficina-'+today()+'.json';a.click()}
function authMessage(err){
 if(err.status===429||err.code==='over_email_send_rate_limit')return 'Limite de tentativas atingido. Procure o último e-mail de confirmação, inclusive no spam. Aguarde antes de tentar novamente.'
 return ({email_not_confirmed:'Falta confirmar seu e-mail. Abra o link mais recente na caixa de entrada ou no spam. Depois volte aqui e clique em Entrar.',invalid_credentials:'E-mail ou senha incorretos. Confira os dados e tente entrar novamente.',weak_password:'Escolha uma senha mais forte.',user_already_exists:'Cadastro existente. Use Entrar.',email_address_invalid:'Confira o endereço de e-mail.'})[err.code]||(err instanceof TypeError?'Não foi possível conectar ao serviço. Confira a conexão e tente novamente.':'O serviço não conseguiu concluir a solicitação. Tente novamente mais tarde.')
}
async function resend(button){
 const email=button.form.elements.email
 if(!email.reportValidity())return
 button.disabled=true
 const msg=$('#msg')
 msg.textContent='Solicitando confirmação…'
 try{await api('/auth/v1/resend','POST',{type:'signup',email:email.value.trim()});msg.textContent='Solicitação recebida. Se o cadastro estiver pendente, confira seu e-mail e o spam. Após confirmar, volte aqui e clique em Entrar.'}
 catch(err){msg.textContent=authMessage(err)}
 finally{setTimeout(()=>button.disabled=false,60000)}
}
async function login(e){e.preventDefault();const form=e.target
 if(form.dataset.busy)return
 form.dataset.busy='1'
 $('#msg').textContent='Verificando acesso…'
 try{
 let signup=e.submitter?.value==='signup'
 let data=await api(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',Object.fromEntries(new FormData(e.target)))
 if(!data.access_token){$('#msg').textContent='Confira o e-mail de confirmação. Depois de confirmar, volte a esta página e clique em Entrar.';return}
 sessionStorage.removeItem(sessionKey)
 localStorage.removeItem(sessionKey)
 useSession(data,$('#rememberAccess').checked?localStorage:sessionStorage,crypto.randomUUID())
 await loadWorkshop()
 }catch(err){const message=sessionToken?'Login aceito, mas não foi possível carregar os dados da oficina. Tente novamente.':authMessage(err);forgetSession();if($('#msg'))$('#msg').textContent=message;else toast(message)}
 finally{delete form.dataset.busy}}
function importLocal(){if(revision)return;db=JSON.parse(localStorage.getItem('oficina-v1'));closeModal();save();render()}
async function loadWorkshop(){
 let [row]=await api('/rest/v1/oficina_dados?select=dados,revisao,impressao')
 printProfile=row?.impressao||{}
 db=row?.dados||seed();revision=row?.revisao||0;openApp(location.hash.slice(5)||'inicio')
 if(!row&&localStorage.getItem('oficina-v1'))modal('Dados locais encontrados','<p>Deseja copiar os registros deste navegador para a conta que acabou de acessar? A cópia local será mantida.</p>'+button('Importar registros','importLocal()')+button('Agora não','closeModal()','secondary'))
}
async function start(){
 if(connected){
  const store=readSession(sessionStorage)?sessionStorage:localStorage
  const saved=readSession(store)
  if(saved?.refresh_token&&saved.access_token&&saved.group){
   $('#app').innerHTML='<main class="access"><h2>Carregando oficina…</h2></main>'
   authStore=store;authState=saved;sessionToken=saved.access_token
   try{await loadWorkshop();return}
   catch(err){
    if([400,401,403].includes(err.status))forgetSession()
    else{
     $('#app').innerHTML='<main class="access"><section><h2>Não foi possível carregar a oficina.</h2>'+button('Tentar novamente','location.reload()')+button('Sair','signOut()','secondary')+'</section></main>'
     return
    }
   }
  }
 }

 if(connected){db=seed();$('#app').innerHTML=`<main class="access"><section><div class="brand" role="img" aria-label="GarageOS"><span class="mark"><i></i><i></i><i></i></span></div><h1>Sua oficina em perfeito funcionamento.</h1><p>Ordens de serviço, veículos e estoque de peças.</p></section><form onsubmit="login(event)"><h2>Acesse sua oficina</h2><label class="form-label">E-mail</label><input class="input" name="email" type="email" required autocomplete="email"><label class="form-label">Senha</label><input class="input" name="password" type="password" required minlength="8" autocomplete="current-password"><label style="display:flex;align-items:center;gap:9px;margin:16px 0 4px;font-size:14px;cursor:pointer"><input type="checkbox" id="rememberAccess" style="width:17px;height:17px;margin:0">Salvar cadastro neste dispositivo</label><button class="button app-primary wide">Entrar</button><button value="signup" class="button secondary wide">Criar conta</button><button type="button" class="button text-btn wide" onclick="resend(this)">Reenviar confirmação</button><p id="msg" role="status">No primeiro acesso, informe seu e-mail e uma senha com pelo menos 8 caracteres e clique em Criar conta.</p></form></main>`;return}
 openApp(location.hash.slice(5)||'inicio')
}
const find=(list,id)=>list.find(x=>x.id===id),owner=id=>find(db.customers,id)?.name||'',carLabel=c=>c.plate+' · '+catalogCaps([c.brand,c.model].filter(Boolean).join(' ')),clean=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),osNo=o=>(o.quote?'ORÇ ':'OS ')+String(o.no).padStart(4,'0')
function customers(){return head('Clientes','Cadastre o responsável pelo veículo.',button('+ Novo cliente','customerForm()'))+panel('Clientes cadastrados','',searchBox('Buscar cliente...')+table(['Nome','Telefone','E-mail','Veículos',''],db.customers.filter(c=>matches(c.name,c.phone,c.email)).map(c=>tr(esc(c.name),esc(c.phone),esc(c.email),db.cars.filter(v=>v.customer===c.id).length,rowAction('Editar',"customerForm('"+c.id+"')")+' '+rowAction('+ Veículo',"carForm('', '"+c.id+"')")))))}
function editForm(title,fields,submit){modal(title,'<form><div class="form-grid">'+fields+'</div>'+formActions()+'</form>');$('.dialog form').onsubmit=e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));for(let k in f)f[k]=f[k].trim();if(submit(f)===false)return;save();closeModal();render();toast('Cadastro salvo.')}}
function customerForm(id){let c=find(db.customers,id)||{};editForm(id?'Editar cliente':'Novo cliente',field('Nome','name',c.name,'text','required')+field('Telefone','phone',c.phone,'tel')+field('E-mail','email',c.email,'email')+field('CPF ou CNPJ (opcional)','doc',c.doc),f=>{if(!f.name)return false;if(id)Object.assign(c,f);else db.customers.push({...f,id:uid()})})}
function selectField(label,name,list,selected,change='',required=true){return '<label><span class="form-label">'+label+'</span><select '+(required?'required ':'')+'class="input" name="'+name+'" onchange="'+change+'"><option value="">Selecione</option>'+list.map(([id,t])=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function mechanicNames(){
 const archived=new Set((db.archivedMechanics||[]).map(osNorm))
 const history=db.orders.flatMap(o=>(o.cars||[o.car]).map(v=>v?.mechanic||v?.tech)).filter(n=>n&&!archived.has(osNorm(n)))
 return [...new Map([...history,...(db.mechanics||[])].map(n=>[osNorm(n),n])).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'))
}
function mechanicsPage(){
 const rows=mechanicNames().map((name,i)=>{
  if(!osNorm(name).includes(osNorm(query)))return ''
  const active=periodRows(db.orders).filter(o=>!o.done&&!o.cancelled&&!o.removedFromHistory&&(o.cars||[o.car]).some(v=>osNorm(v?.message||v?.mechanic||v?.tech)===osNorm(name))).length
  return tr(esc(name),active,'<div class="actions">'+rowAction('Editar','mechanicForm('+i+')')+rowAction('Remover','removeMechanic('+i+')')+'</div>')
 }).filter(Boolean)
 return head('Mecânicos','Cadastre os profissionais disponíveis nas ordens de serviço.',button('+ Novo mecânico','mechanicForm()'))+panel('Lista de mecânicos','', '<div class="toolbar">'+searchBox('Buscar mecânico...')+'</div>'+table(['Nome','Ordens em aberto','Ações'],rows,'Nenhum mecânico encontrado.'))
}
function registerWorkshopMechanic(name){
 const names=mechanicNames()
 if(!names.some(n=>osNorm(n)===osNorm(name)))names.push(name)
 db.mechanics=names
 db.archivedMechanics=(db.archivedMechanics||[]).filter(n=>osNorm(n)!==osNorm(name))
 for(const r of db.payRules||[])if(osNorm(r.name)===osNorm(name))r.hidden=false
}
function mechanicForm(index){
 const names=mechanicNames(),old=names[index]
 editForm(old?'Editar mecânico':'Novo mecânico',field('Nome do mecânico','name',old||'','text','required maxlength="80"'),f=>{
  if(!osNorm(f.name)||names.some((n,i)=>i!==index&&osNorm(n)===osNorm(f.name))){toast('Informe um nome que ainda não esteja cadastrado.');return false}
  if(old){
   if(osNorm(old)!==osNorm(f.name))(db.archivedMechanics??=[]).push(old)
   for(const r of [...(db.payRules||[]),...(db.wageSettlements||[])])if(osNorm(r.name)===osNorm(old))r.name=f.name
   names[index]=f.name
   for(const o of db.orders.filter(o=>!o.done&&!o.cancelled)){
    for(const v of [...(o.cars||[]),o.car])if(v&&osNorm(v.message||v.mechanic||v.tech)===osNorm(old)){
     v.mechanic=v.message=f.name
     if(v.tech)v.tech=f.name
    }
    if(osNorm(o.tech)===osNorm(old))o.tech=f.name
   }
    db.mechanics=names
  }else registerWorkshopMechanic(f.name)
 })
}
async function removeMechanic(index){
 const names=mechanicNames(),name=names[index]
 if(!name||conflict||!confirm('Remover '+name+' da lista de mecânicos e da aba de pagamentos dos mecânicos? Os valores pendentes sairão dos totais. As OS e os acertos anteriores serão preservados.'))return
 db.mechanics=names.filter(n=>n!==name)
 ;(db.archivedMechanics??=[]).push(name)
 save();await queue
 if(!conflict){render();toast('Mecânico removido.')}
}
function carsPage(){return head('Veículos','Consulte o histórico por placa ou proprietário.',button('+ Novo veículo','carForm()'))+panel('Veículos cadastrados','',searchBox('Buscar placa, modelo ou cliente...')+table(['Placa','Marca e modelo','Ano','Cliente','Ordens',''],db.cars.filter(c=>matches(c.plate,c.brand,c.model,owner(c.customer))).map(c=>tr(esc(c.plate),esc(catalogCaps([c.brand,c.model].filter(Boolean).join(' '))),esc(c.year),esc(owner(c.customer)),periodRows(db.orders).filter(o=>(o.cars||[o.car]).some(v=>v.id===c.id)).length,rowAction('Editar',"carForm('"+c.id+"')")+' '+rowAction('Histórico',"historyCar('"+c.id+"')")))))}
function historyCar(id){modal('Histórico do veículo',orderTable(periodRows(db.orders).filter(o=>(o.cars||[o.car]).some(v=>v.id===id))))}
const carColors=['Amarelo','Azul','Bege','Branco','Bronze','Cinza','Dourado','Laranja','Marrom','Prata','Preto','Rosa','Roxo','Verde','Vermelho','Vinho']
function baseColor(value){
 const words=osNorm(value).split(/[^a-z]+/)
 const aliases={grafite:'Cinza',chumbo:'Cinza',bordo:'Vinho',violeta:'Roxo'}
 for(const word of words){
  const match=carColors.find(c=>osNorm(c)===word||osNorm(c).replace(/o$/,'a')===word)
  if(match)return match
  if(Object.hasOwn(aliases,word))return aliases[word]
 }
 return ''
}
function colorField(value='',required=true){
 return selectField('Cor','color',carColors.map(c=>[c,c]),baseColor(value),'',required)
}
function carForm(id,customer){if(!db.customers.length)return customerForm();let c=find(db.cars,id)||{};editForm(id?'Editar veículo':'Novo veículo',selectField('Cliente','customer',db.customers.map(x=>[x.id,x.name]),c.customer||customer)+vehicleFields(c)+colorField(c.color,false),f=>{f.plate=clean(f.plate);if(!validVehicle(f)) {toast("Selecione um modelo da marca escolhida.");return false}if(!f.plate||db.cars.some(v=>v.plate===f.plate&&v.id!==id)){toast('Confira o modelo e a placa. A placa deve ser única.');return false}if(id)Object.assign(c,f);else db.cars.push({...f,id:uid()})});bindVehicles($('.dialog form'))(c)}
let osCriteria={client:'',vehicle:'',mechanic:''},osDays=new Set()
const osNorm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
function osMatches(o,range=periodRange()){
 const includes=(value,term)=>osNorm(value).includes(osNorm(term))
 if(osDays.size?!osDays.has(o.date):!inRange(o.date,range))return false
 if(!includes(o.client.name,osCriteria.client))return false
 return (o.cars||[o.car]).some(v=>includes([carLabel(v),v.color].join(' '),osCriteria.vehicle)&&includes(v.message||v.tech||o.tech,osCriteria.mechanic))
}
function defaultOSDays(){
 const {from,to}=periodRange(),days=new Set()
 for(let day=from;day&&day<=to;day=dayOffset(day,1))days.add(day)
 return days
}
function osTools(){
 const marked=osDays.size||defaultOSDays().size
 const count=Object.values(osCriteria).filter(Boolean).length
 return `<style>
 #osPopup{position:fixed;inset:auto;margin:0;padding:16px;width:min(320px,calc(100vw - 16px));max-height:calc(100dvh - 16px);overflow:auto;border:1px solid #ccc;background:white;color:#111;border-radius:12px;box-shadow:0 8px 30px #0002}
 #osPopup label{display:block;margin-top:10px}
 #osPopup .os-row{display:flex;justify-content:space-between;align-items:center;gap:6px}
 #osPopup .os-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;margin:10px 0;font-size:12px}
 #osPopup .os-grid button{background:white;color:#111;border:1px solid transparent;border-radius:7px;height:29px;cursor:pointer}
 #osPopup .os-grid button:hover,#osPopup button[aria-current=date]{border-color:#111}
 #osPopup .os-grid button[aria-pressed=true],.os-tools button.selected{background:#111;color:white}
 #osPopup .os-end{margin-top:14px}
 </style><div class="actions os-tools">
 <button class="icon-btn ${count?'selected':''}" onclick="openOSFilter(this,false)">Filtros${count?' ('+count+')':''}</button>
 <button class="icon-btn ${marked?'selected':''}" onclick="openOSFilter(this,true)">Datas${marked?' ('+marked+')':''}</button>
 </div><div id="osPopup" popover="auto" role="dialog"></div>`
}
function openOSFilter(anchor,dates){
 const defaults=dates?defaultOSDays():new Set()
 const pop=$('#osPopup'),draft=new Set(osDays.size?osDays:defaults)
 const month=new Date(([...draft].sort()[0]||today()).slice(0,7)+'-01T12:00:00')
 function place(){
  const r=anchor.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight
  pop.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px'
  pop.style.top=Math.max(8,Math.min(innerHeight-h-8,r.top>=h-24?r.top-h-6:r.bottom+6))+'px'
 }
 function apply(){
  if(dates)osDays=draft.size===defaults.size&&[...draft].every(d=>defaults.has(d))?new Set():draft
  else osCriteria=Object.fromEntries([...new FormData(pop.querySelector('form'))].map(([k,v])=>[k,v.trim()]))
  pop.hidePopover();render()
 }
 function draw(){
  let content=''
  if(dates){
   const y=month.getFullYear(),m=month.getMonth()
   const prefix=y+'-'+String(m+1).padStart(2,'0')+'-'
   const days=Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
    const iso=prefix+String(i+1).padStart(2,'0')
    return `<button type="button" data-day="${iso}" aria-label="${dateBR(iso)}" aria-pressed="${draft.has(iso)}" ${iso===today()?'aria-current="date"':''}>${i+1}</button>`
   })
   content=`<div class="os-row"><button type="button" class="icon-btn" data-shift="-1" aria-label="Mês anterior">‹</button><b>${month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</b><button type="button" class="icon-btn" data-shift="1" aria-label="Próximo mês">›</button></div>
   <div class="os-grid">${'DSTQQSS'.split('').map(d=>'<b>'+d+'</b>').join('')}${'<span></span>'.repeat(month.getDay())}${days.join('')}</div><small>Data de abertura · <span id="marked">${draft.size}</span> dia(s) marcado(s)</small>`
  }else content='<b>Filtrar ordens</b>'+field('Cliente','client',osCriteria.client)+field('Veículo','vehicle',osCriteria.vehicle,'text','placeholder="Placa, marca ou modelo"')+(typeof mechanicSelect==='function'?mechanicSelect(osCriteria.mechanic):field('Mecânico','mechanic',osCriteria.mechanic))
  pop.innerHTML='<form>'+content+'<div class="os-row os-end"><button type="button" class="icon-btn" id="clearOS">'+(dates&&defaults.size?'Restaurar padrão':'Limpar')+'</button><button class="button small app-primary">Aplicar</button></div></form>'
  pop.querySelector('form').onsubmit=e=>{e.preventDefault();apply()}
  $('#clearOS').onclick=()=>{draft.clear();pop.querySelectorAll('input,select').forEach(el=>el.value='');apply()}
  pop.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>{month.setMonth(month.getMonth()+Number(b.dataset.shift));draw()})
  pop.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{
   const d=b.dataset.day
   if(draft.has(d))draft.delete(d);else draft.add(d)
   b.setAttribute('aria-pressed',String(draft.has(d)));$('#marked').textContent=draft.size
  })
  if(!pop.matches(':popover-open'))pop.showPopover()
  place()
 }
 pop.setAttribute('aria-label',dates?'Datas de abertura':'Filtros de ordens')
 draw()
}
function ordersPage(){
 const range=periodRange()
 const visible=db.orders.filter(o=>!o.removedFromHistory&&osMatches(o,range))
 let active=visible.filter(x=>!x.done&&!x.cancelled)
 return head('Ordens de serviço','Acompanhe os carros da entrada à entrega.',button('+ Nova ordem','newOrder()'))+'<div class="metrics">'+metric('Em aberto',active.length,'Veículos em atendimento','◷')+metric('Concluídas',visible.filter(x=>x.done).length,'Ordens finalizadas','✓')+metric('Valor em aberto',brl(active.reduce((s,x)=>s+x.total,0)),'Peças e mão de obra','$')+restockCard()+'</div>'+panel('Histórico da oficina','', '<div class="toolbar">'+searchBox('Buscar OS, cliente ou placa...')+osTools()+'<div class="actions">'+['Todas','Abertas','Concluídas','Removidas'].map((s,i)=>rowAction(s,"filter='"+(i?s:'todos')+"';render()")).join('')+'</div></div>'+orderTable(db.orders.filter(o=>osMatches(o,range)&&!!o.removedFromHistory===(filter==='Removidas')&&matches(osNo(o),o.client.name,...(o.cars||[o.car]).map(carLabel))&&(filter==='todos'||filter==='Removidas'||!o.cancelled&&!!o.done===(filter==='Concluídas'))),true),filter==='todos'?'':tag(filter))
}
function laborTotal(order){
 const isLabor=name=>osNorm(name).replace(/[\s-]+/g,' ')==='mao de obra'
 if(!order.cars)return !order.service||isLabor(order.service)?num(order.labor):0
 return money((order.items||[]).reduce((sum,item)=>{
  if(item.kind!=='service')return sum
  const title=itemTitle(item)
  return isLabor(title)?sum+costLine(item):sum
 },0))
}
function orderStatusTag(o){
 if(o.cancelled)return tag('Cancelada',o.done?'':'warn')
 const [label,ink,bg,border]=o.delivered?['Entregue','#79e7ac','#14372a','#297452']:
  o.done?['Finalizado','#96d6ff','#142f49','#397da8']:
  ['Em andamento','#ffe275','#393115','#8b7528']
 return `<span class="tag" style="color:${ink};background:${bg};border:1px solid ${border}">${label}</span>`
}
function orderTable(list,historyActions=false){
 const amounts=list.map(laborTotal)
 const grid=table(['Ordem','Cliente','Veículo','Total','Mão de obra','Situação',''],list.map((o,index)=>tr('<b>'+osNo(o)+'</b><br>'+dateBR(o.date),esc(o.client.name),(o.cars||[o.car]).map(v=>esc(carLabel(v))).join('<br>'),brl(o.total),brl(amounts[index]),orderStatusTag(o),'<div class="actions">'+rowAction('Ver OS',"viewOrder('"+o.id+"')")+(historyActions&&!o.done&&!o.cancelled&&!o.removedFromHistory?rowAction('Editar',"newOrder('"+o.id+"')"):'')+(historyActions?rowAction(o.removedFromHistory?'Restaurar':'Remover',"toggleHistory('"+o.id+"')"):'')+'</div>')),'Nenhuma ordem encontrada. Use “Nova ordem” para iniciar um atendimento.')
 if(!historyActions)return grid
 const sum=money(amounts.reduce((total,value)=>total+value,0))
 return grid+'<footer style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-top:12px;padding:16px 20px;background:#111;color:white;border-radius:9px"><b>Total de mão de obra</b><strong style="font-size:21px;font-variant-numeric:tabular-nums">'+brl(sum)+'</strong></footer>'
}
async function toggleHistory(id){
 const o=find(db.orders,id)
 if(!o||conflict)return
 const removing=!o.removedFromHistory
 if(removing&&!confirm('Remover '+osNo(o)+' de '+o.client.name+' do histórico? A ordem ficará em Removidas. Pagamentos e estoque serão preservados.'))return
 o.removedFromHistory=removing
 save()
 await queue
 if(!conflict){render();toast(removing?'OS removida do histórico.':'OS restaurada.')}
}
function addPart(item={}){
 let el=document.createElement('div');el.className='partline';el.dataset.price=item.price??'';el.dataset.id=item.id||''
 el.innerHTML=selectField('Peça','part',db.products.map(p=>[p.id,p.name+' · '+brl(p.price)+' · '+p.stock+' un.']),item.id,'calc()')+field('Quantidade','qty',item.qty||1,'number','required min="1" step="1"')+'<button type="button" aria-label="Remover peça" class="icon-btn" onclick="this.parentNode.remove();calc()">×</button>'
 $('#parts').append(el);calc()
}
function lines(){return Array.from(document.querySelectorAll('.partline')).map(el=>{let p=find(db.products,el.querySelector('select').value);return p&&{id:p.id,name:p.name,qty:num(el.querySelector('input').value),price:el.dataset.id===p.id?num(el.dataset.price):p.price}}).filter(Boolean)}
const amount=(labor,items)=>Math.round((labor+items.reduce((s,x)=>s+x.qty*x.price,0))*100)/100
function calc(){$('#sum').textContent=brl(amount(num($('[name=labor]').value),lines()))}
function settle(o){
 if(!o||o.done)return false
 if(o.items.some(i=>!find(db.products,i.id)||find(db.products,i.id).stock<i.qty))return false
 o.items.forEach(i=>find(db.products,i.id).stock-=i.qty)
 o.done=true;o.end=today();return true
}
function completeOrder(id){
 let o=find(db.orders,id)
 if(!settle(o))return toast('Confira o estoque. Há peças indisponíveis ou a ordem já foi concluída.')
 save();render();viewOrder(id);toast('Ordem concluída. Estoque atualizado.')
}
function pixKind(key){
 if(!key||key.includes('@'))return 'email'
 if(key.startsWith('+'))return 'phone'
 if(/^\d{11}$/.test(key))return 'cpf'
 if(/^\d{14}$/.test(key))return 'cnpj'
 return 'random'
}
function normalizePix(kind,raw){
 let key=raw.trim()
 if(!key)return ''
 if(kind==='email'){
  key=key.toLowerCase()
  if(key.length<=77&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(key)&&! /[^!-~]/.test(key))return key
 }
 if(kind==='random'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(key))return key.toLowerCase()
 if(kind==='phone'){
  key=key.replace(/[()\s-]/g,'')
  if(/^\d{10,11}$/.test(key))key='+55'+key
  if(/^55\d{10,11}$/.test(key))key='+'+key
  if(/^\+[1-9]\d{7,14}$/.test(key))return key
 }
 if(kind==='cpf'||kind==='cnpj'){
  key=key.replace(/[.\/\s-]/g,'')
  if(/^\d+$/.test(key)&&key.length===(kind==='cpf'?11:14))return key
 }
 throw Error('Confira o tipo e o formato da chave Pix.')
}
function pixFields(){
 const key=printProfile.pix||''
 return '<div class="form-grid" style="margin-top:16px">'+
 selectField('Tipo de chave Pix','pixKind',[['email','E-mail'],['phone','Telefone'],['cpf','CPF'],['cnpj','CNPJ'],['random','Chave aleatória']],pixKind(key))+
 field('Chave Pix','pixKey',key,'text','maxlength="77" autocomplete="off" spellcheck="false"')+
 field('Cidade do recebedor','pixCity',printProfile.city||'','text','maxlength="60"')+
 '</div><small>Use a chave cadastrada no banco. Deixe a chave em branco para retirar o Pix da impressão A4.</small><div id="pixError" role="alert" style="color:#991b1b"></div>'
}
async function saveWorkshop(form){
 const f=form.elements
 const city=f.pixCity.value.trim(),name=f.empresa.value.trim()
 const error=$('#pixError')
 error.textContent=''
 let pix
 try{
  pix=normalizePix(f.pixKind.value,f.pixKey.value)
  if(!name)throw Error('Informe o nome da oficina.')
  if(pix&&!city)throw Error('Informe a cidade do recebedor.')
  if(pix)pixText(pix,name,city,1,1)
 }catch(err){error.textContent=err.message;return}
 if(pix!==(printProfile.pix||'')&&!confirm(pix?'Confirme a chave Pix que aparecerá nas próximas impressões: '+pix:'Retirar a chave e o QR Code das próximas impressões?'))return
 const profile={...printProfile,pix,city}
 db.name=name;db.contact=f.contato.value.trim()
 form.inert=true
 try{
  save(profile);await queue
  if(conflict)return
  printProfile=profile
  render();toast('Configurações salvas.')
 }catch{error.textContent='Não foi possível salvar as configurações.'}
 finally{form.inert=false}
}
function settings(){return head('Configurações','Dados da oficina e preferências do sistema.',button('Delimitante padrão de data','dateControl()','secondary'))+'<p class="subtle">Período padrão · '+periodLabel()+'</p>'+panel('Identificação da oficina','', (typeof logoControls==='function'?logoControls():'')+'<form onsubmit="event.preventDefault();saveWorkshop(this)">'+field('Nome da oficina','empresa',db.name,'text','required')+field('CNPJ, endereço e telefone','contato',db.contact)+pixFields()+'<br><br><button class="button app-primary">Salvar</button></form><br>'+button('Baixar cópia dos dados','backup()','secondary')+(connected?button('Sair','signOut()','secondary'):'<p>Armazenamento local neste navegador.</p>'))}

const money=n=>Math.round(n*100)/100
function costLine(l){return money(l.qty*l.price-(l.discount||0))}
function totals(o){
 const subtotal=money(o.items.reduce((n,l)=>n+costLine(l),0))
 const total=money(subtotal+num(o.extra)-num(o.discount))
 return {subtotal,total}
}
function finish(o,deliver){
 if(o.quote)return false
 const used=new Map()
 for(const l of o.items.filter(l=>l.kind==='part'))used.set(l.id,(used.get(l.id)||0)+l.qty)
 if(o.done||o.cancelled||[...used].some(([id,q])=>!(find(db.products,id)?.stock>=q)))return false
 used.forEach((q,id)=>find(db.products,id).stock-=q)
 o.done=true;o.delivered=deliver;o.end=today();o.closed=new Date().toLocaleString('pt-BR');return true
}
const localClock=()=>today()+'T'+new Date().toTimeString().slice(0,5)
function orderInfoBlocks(o,v){
 const opening=o.date?dateBR(o.date)+' '+(o.opened?.slice(11,16)||''):''
 const closing=o.closed||(o.end?dateBR(o.end):'')
 return [[o.quote?'Número do orçamento':'Número da OS',o.no?osNo(o):'Nova OS'],['Cliente',o.client?.name],['Celular',o.client?.phone],['Veículo',v?carLabel(v):''],['Data / hora de abertura',opening],['Data / hora de fechamento',closing]].map(([label,value])=>`<div><span>${label}</span><b>${esc(value||'—')}</b></div>`).join('')
}
function newQuote(id){
 if(page!=='orcamentos')openApp('orcamentos')
 newOrder(id,id?2:0,true)
}
function quotesPage(){
 const list=periodRows(db.quotes||[]).filter(q=>matches(osNo(q),q.client.name,...q.cars.map(carLabel)))
 return head('Orçamentos','Consulte e edite propostas sem movimentar o estoque ou gerar cobranças.',button('+ Novo orçamento','newQuote()'))+
 panel('Histórico de orçamentos','','<div class="toolbar">'+searchBox('Buscar orçamento, cliente ou placa...')+'</div>'+
 table(['Orçamento','Cliente','Veículo','Total','Ações'],list.map(q=>tr('<b>'+osNo(q)+'</b><br>'+dateBR(q.date),esc(q.client.name),q.cars.map(v=>esc(carLabel(v))).join('<br>'),brl(q.total),
 '<div class="actions">'+rowAction('Ver orçamento',"viewQuote('"+q.id+"')")+rowAction('Editar',"newQuote('"+q.id+"')")+rowAction('Transformar em OS',"convertQuote('"+q.id+"')")+'</div>')),'Nenhum orçamento encontrado.'))
}
async function convertQuote(id){
 const q=find(db.quotes||[],id)
 if(!q||conflict)return
 const opened=localClock()
 const order={...structuredClone(q),id:uid(),no:db.next,opened,date:opened.slice(0,10),
  sourceQuote:{id:q.id,no:q.no,date:q.date,opened:q.opened}}
 delete order.quote
 const before={orders:db.orders,quotes:db.quotes,next:db.next}
 db.orders=[order,...db.orders]
 db.quotes=db.quotes.filter(x=>x.id!==id)
 db.next++
 try{
  save()
  await queue
  if(conflict){Object.assign(db,before);return}
 }catch{
  Object.assign(db,before)
  toast('Não foi possível salvar a OS. O orçamento foi mantido.')
  return
 }
 closeModal()
 openApp('ordens')
 newOrder(order.id)
 toast(osNo(q)+' convertido em '+osNo(order)+'.')
}
function viewQuote(id){
 const q=find(db.quotes||[],id)
 if(!q)return
 modal(osNo(q),receipt(q)+'<div class="modal-actions">'+button('Editar',"newQuote('"+id+"')",'secondary')+button('Imprimir',"printMenu(find(db.quotes,'"+id+"'))",'secondary')+button('WhatsApp',"shareMenu(find(db.quotes,'"+id+"'))",'secondary')+button('Transformar em OS',"convertQuote('"+id+"')")+'</div>')
 $('.dialog').style.maxWidth='780px'
}
function storeDocument(o){
 const collection=o.quote?(db.quotes??=[]):db.orders
 const i=collection.findIndex(x=>x.id===o.id)
 if(i>=0)collection[i]=structuredClone(o)
 else{
  collection.unshift(structuredClone(o))
  if(o.quote)db.nextQuote=o.no+1
  else db.next++
 }
}
function newOrder(id,step=id?2:0,quote=false){
 const prior=find(quote?(db.quotes||[]):db.orders,id)
 if(quote&&id&&!prior)return
 if(prior?.done||prior?.cancelled)return viewOrder(id)
 let o=prior?structuredClone(prior):{id:uid(),...(quote?{quote:true,no:db.nextQuote||1}:{no:db.next}),date:today(),opened:localClock(),cars:[],items:[],total:0}
 if(!o.cars){o.cars=[{...o.car,km:o.km,tech:o.tech,notes:o.notes??o.issue,internal:o.internal}];o.items=o.items.map(l=>({...l,kind:'part',vehicle:o.car.id}));if(o.service||o.labor)o.items.push({kind:'service',name:o.service||'Mão de obra',qty:1,price:o.labor||0,vehicle:o.car.id})}
 let index=0,dirty=false
 const labels=['Cliente','Veículos','Serviços / Produtos']
 if(!quote)labels.push('Pagamentos')
 modal('GarageOS · '+osNo(o),`<style media="screen">
 #modal>.dialog.studio{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;border-radius:0;box-shadow:none;display:flex;flex-direction:column}
 .dialog.studio>.panel-head{flex:none}
 #studio{display:flex;flex-direction:column;flex:1 0 auto}
 #studio>*{flex-shrink:0}
 #lineform [hidden]{display:none!important}
 #studio .barinfo{display:grid;grid-template-columns:.7fr 1.5fr 1fr 1.4fr 1.1fr 1.1fr;gap:10px;padding:14px 0}
 #studio .barinfo>div{background:var(--graphite);border:1px solid var(--line);border-radius:10px;padding:11px 13px;min-width:0;height:100%;box-shadow:0 3px 9px #0002}
 #studio .barinfo span{display:block;font-size:12px;color:var(--muted);margin-bottom:5px}
 #studio .barinfo b{display:block;font-size:14px;color:var(--ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
 @media(max-width:1200px){#studio .barinfo{grid-template-columns:repeat(3,1fr)}}
 @media(max-width:650px){#studio .barinfo{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#studio .barinfo>div{padding:8px}}
 #supplierBox{min-width:0}
 #supplierBox button{margin-top:6px}
 #studio>#stage{flex-grow:1}
 #listed .item-total{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:12px 16px;background:#f5f5f5;border-radius:8px;margin:6px 0 20px;font-weight:600}
 #listed .item-total strong{font-variant-numeric:tabular-nums;font-size:17px}
 #studio .osfoot{background:#000;color:#fff;border-top-color:#000}
 #studio .osfoot .secondary{background:#000;color:#fff;border-color:#888}
 #studio .osfoot .secondary:hover{color:#111}
 #studio .osfoot .app-primary{background:#fff;color:#111;border-color:#fff}
 #studio .osfoot .app-primary:hover{background:#ddd}
 #listed .parts-total,#listed .service-total{background:#dedede;color:#111}
 #listed .parts-total{padding:16px}
 #listed .parts-total small{display:block;font-weight:400;color:#444;margin-top:4px}
 #listed .parts-total strong{font-size:21px}
 </style><div id="studio"></div>`)
 const box=$('.dialog'),root=$('#studio')
 box.classList.add('studio')
 $('#modal').onclick=null
 const exit=()=>{if(!dirty||confirm('Descartar as alterações ainda não salvas?')){closeModal();render();return true}}
 box.querySelector('.close').onclick=exit
 box.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();exit()}}
 const act=(label,fn,cls='secondary')=>'<button type="button" class="button small '+cls+'" data-fn="'+fn+'">'+label+'</button>'
 const val=form=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
 const bind=(key,fn)=>{root.querySelectorAll('[data-fn="'+key+'"]').forEach(b=>b.onclick=fn)}
 const rows=(arr,fn)=>arr.map(fn).join('')
 const area=(name,title,v)=>'<label><span class="form-label">'+title+'</span><textarea class="input" name="'+name+'">'+esc(v)+'</textarea></label>'
 function pop(title,body,submit,label='Confirmar'){
  const d=document.createElement('dialog');d.className='aux'
  d.innerHTML='<form><div class="panel-head"><h3>'+title+'</h3><button type="button" class="close" aria-label="Fechar">×</button></div>'+body+(submit?'<div class="modal-actions"><button class="button app-primary">'+label+'</button></div>':'')+'<div class="err" role="alert"></div></form>'
  box.append(d);d.querySelector('.close').onclick=()=>d.close();d.onclose=()=>d.remove();d.onkeydown=e=>e.stopPropagation()
  d.querySelector('form').onsubmit=e=>{e.preventDefault();const err=submit?.(val(e.target));if(typeof err==='string')d.querySelector('.err').textContent=err;else d.close()}
  d.showModal();return d
 }
 const key=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
 function supplierNames(){
  const names=[...(db.suppliers||[]),...db.orders.flatMap(order=>(order.items||[]).map(l=>l.supplier))]
  return [...new Map(names.filter(n=>typeof n==='string'&&n.trim()).map(n=>[key(n),n.trim()]).reverse()).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'))
 }
 function rememberSupplier(name){
  if(!key(name))return
  db.suppliers=[name.trim(),...supplierNames().filter(n=>key(n)!==key(name))]
 }
 function draw(s=step){
  step=s;const c=o.client,v=o.cars[index]
  root.innerHTML=`<nav class="tabs4" ${quote?'style="grid-template-columns:repeat(3,minmax(0,1fr))"':''}>${rows(labels,(l,i)=>'<button class="'+(i===s?'on':'')+'" '+((i===1&&!c||i>1&&!v)?'disabled':'')+'>'+l+'</button>')}</nav>
   <div class="barinfo">${orderInfoBlocks(o,v)}</div>
   <div id="stage"></div>
   <div class="osfoot"><div>${quote?'Total do orçamento':'Total da OS'} <strong id="grand"></strong></div><div class="actions">${act('Imprimir','print')+(quote?'':act('Opções','options'))+act('WhatsApp','share')+act(quote?'Salvar orçamento':'Salvar OS','save','app-primary')}</div></div>`
  root.querySelectorAll('.tabs4 button').forEach((b,i)=>b.onclick=()=>draw(i))
  const stage=$('#stage')
  if(s===0){
   stage.innerHTML=`<h3>Identificação do cliente</h3><div class="fields">${field(quote?'Número do orçamento':'Número da OS','number',o.no,'text','readonly')+field('Data e hora de abertura','opened',o.opened||o.date+'T08:00','datetime-local','required')}<div style="min-width:0"><label class="form-label" for="lookup">Pesquisar cliente</label><input type="search" class="input" id="lookup" autocomplete="off" placeholder="Nome, documento ou telefone" aria-controls="matchesOS"><div id="matchesOS"></div></div></div>
   <style>.fields:has(#lookup){align-items:start;margin-bottom:14px}#matchesOS .optionsOS{margin:4px 0 0;max-height:176px;gap:0;border:1px solid var(--line);border-radius:8px;background:white;font-size:14px}#matchesOS button{border:0;border-radius:0;min-height:34px;padding:6px 10px;font-size:14px;line-height:1.35;align-items:center;overflow-wrap:anywhere}#matchesOS button+button{border-top:1px solid var(--line)}#matchesOS button:hover,#matchesOS button:focus-visible{background:#eaf5ec}#matchesOS button b{font-weight:600}@media(pointer:coarse){#matchesOS button{min-height:42px}}</style>${act('+ Novo cliente','newclient')}${c?'<div class="notice">'+[c.name,c.doc,c.email,c.phone,c.whatsapp].filter(Boolean).map(esc).join(' · ')+'</div>':''}
   <div class="toolbar">${selectField('Local do serviço','local',[['Interno','Interno'],['Externo','Externo']],o.local||'Interno')}${c?act('Continuar para veículos','next','app-primary'):''}</div>`
   stage.querySelector('[name=opened]').oninput=e=>{o.opened=e.target.value;o.date=o.opened.slice(0,10);root.querySelector('.barinfo').innerHTML=orderInfoBlocks(o,v);dirty=true}
   stage.querySelector('[name=local]').onchange=e=>{o.local=e.target.value;dirty=true}
   function choose(x){if(o.cars.length&&x.id!==c?.id)return toast('Remova os veículos antes de trocar o cliente.');o.client={...x};dirty=true;draw(1)}
   const norm=x=>String(x||'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')
   function search(){
    const q=norm($('#lookup').value)
    const host=$('#matchesOS')
    host.replaceChildren()
    if(!q)return
    const results=document.createElement('div')
    results.className='optionsOS'
    host.append(results)
    const list=db.customers.filter(x=>[x.name,x.phone,x.email,x.doc,x.whatsapp].some(y=>norm(y).includes(q)))
    results.innerHTML=rows(list,x=>'<button><b>'+esc(x.name)+'</b>'+esc(x.phone)+'</button>')||'Nenhum cliente encontrado.'
    results.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>choose(list[i]))
   }
   $('#lookup').value='';$('#lookup').oninput=search;bind('next',()=>draw(1))
   bind('newclient',()=>pop('Cadastrar cliente',field('Nome','name','','text','required')+field('Telefone','phone')+field('WhatsApp','whatsapp')+field('E-mail','email','','email')+field('CPF ou CNPJ','doc'),f=>{if(!f.name)return 'Informe o nome.';f.id=uid();db.customers.push(f);save();choose(f)},'Cadastrar e selecionar'))
  }
  if(s===1){
   const garage=db.cars.filter(x=>x.customer===c.id)
   stage.innerHTML=`<div class="split"><form id="caradd"><h3>Veículo do cliente</h3>${selectField('Cadastro','registered',[['new','Novo veículo'],...garage.map(x=>[x.id,carLabel(x)])],'new')}
    <div class="form-grid">${vehicleFields()+colorField()+field('KM atual','km','','number','min="0"')}</div>
    <details><summary>Campos personalizados</summary>${area('custom','Informações adicionais do veículo','')}</details><label><input type="checkbox" name="remember" disabled autocomplete="off"> Salvar no cadastro do cliente</label>
    <div class="modal-actions"><button class="button app-primary">${quote?'Adicionar ao orçamento':'Adicionar à OS'}</button></div></form>
    <div><h3>${quote?'Veículos do orçamento':'Veículos da ordem'}</h3>${table(['Marca','Modelo','Placa',''],o.cars.map((x,i)=>tr(esc(catalogCaps(x.brand)),esc(catalogCaps(x.model)),esc(x.plate),act('Remover','remove'+i))))}${v?act('Serviços e produtos','next','app-primary'):''}</div></div>`
   const car=$('#caradd')
   const fillVehicle=bindVehicles(car);fillVehicle()
   car.elements.registered.onchange=e=>{const x=find(garage,e.target.value)||{};fillVehicle(x);car.elements.color.value=baseColor(x.color);for(let k of ['plate','km','custom'])car.elements[k].value=x[k]??''}
   car.onsubmit=e=>{e.preventDefault();let {registered,remember,...f}=val(car);f.plate=clean(f.plate)
    if(!validVehicle(f))return toast("Selecione um modelo da marca escolhida.")
    if(!f.plate||!f.color||o.cars.some(x=>x.plate===f.plate)||db.cars.some(x=>x.plate===f.plate&&x.id!==registered))return toast('Confira os campos e se a placa já está cadastrada.')
    f.id=registered==='new'?uid():registered;f.customer=c.id
    o.cars.push(f);index=o.cars.length-1;dirty=true;draw(2)}
   o.cars.forEach((x,i)=>bind('remove'+i,()=>{if(o.items.some(l=>l.vehicle===x.id))return toast('Remova primeiro os itens deste carro.');o.cars.splice(i,1);index=0;dirty=true;draw()}))
   bind('next',()=>draw(2))
  }
  if(s===2){
   const catalog=[...db.products,...(db.jobs||[])]
   const mechanicOptions=()=>{
    const selected=v.message??v.tech??''
    const names=[selected,...mechanicNames()]
    const unique=[...new Map(names.filter(key).reverse().map(n=>[key(n),n])).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'))
    return '<option value="">Selecione o mecânico</option>'+unique.map(n=>'<option value="'+esc(n)+'" '+(n===selected?'selected':'')+'>'+esc(n)+'</option>').join('')
   }
   const mechanicField='<div><label class="form-label" for="osMechanic">Mecânico</label><div style="display:flex;gap:6px"><select class="input" name="message" id="osMechanic">'+mechanicOptions()+'</select>'+act('+ Cadastrar','newMechanic')+'</div></div>'
   stage.innerHTML=`<div class="toolbar">${selectField('Veículo em atendimento','current',o.cars.map(x=>[x.id,carLabel(x)]),v.id)+act('+ Outro veículo','another')}</div>
   <div id="info" class="fields">${mechanicField+selectField('Status','status',[['open','Em espera'],['work','Em andamento'],['ready','Serviço finalizado']],v.status||'work')+field('KM atual','km',v.km,'number','min="0"')+area('internal','Anotações internas · privadas',v.internal)+area('notes','Observações na nota',v.notes)}</div>
   <div class="toolbar">${act('Fotos ('+(v.photos||[]).length+')','photos')+act('Desfazer alterações','undo')}</div>
   <form id="lineform"><h3>Produtos e serviços</h3><div class="fields">${field('Pesquisar cadastro','lookupItem','','search','autocomplete="off" placeholder="Buscar por nome"')}
   ${selectField('Tipo','kind',[['service','Serviço'],['part','Peça do estoque'],['external','Peça externa · sem estoque'],['customer','Fornecida pelo cliente']],'service')+'<div id="supplierBox">'+'<label><span class="form-label">Auto Peça</span><select name="supplier" class="input"></select></label>'+act('+ Cadastrar Auto Peça','saveSupplier')+'</div>'+field('Descrição','itemDescription','','text','placeholder="Pode deixar em branco"')+field('Quantidade','qty',1,'number','min="1" required')+field('Valor unitário (R$)','price',0,'number','min="0" step=".01" required')+field('Desconto do item (R$)','discount',0,'number','min="0" step=".01" required')}
   ${selectField('Lado','side',[['Direito','Direito'],['Esquerdo','Esquerdo']],'','',false)+selectField('Posição','position',[['Dianteiro','Dianteiro'],['Traseiro','Traseiro']],'','',false)}</div>
   <div class="toolbar"><b id="preview"></b><div class="actions">${act('+ Novo produto ou serviço','create')}${act('Limpar','clear')}<button class="button app-primary small">Adicionar item</button></div></div></form>
   <div id="listed"></div>
   ${quote?`<details><summary>Adicionais do orçamento</summary><div class="fields">${field('Descrição do adicional','extraName',o.extraName)+field('Valor adicional (R$)','extra',o.extra||0,'number','min="0" step=".01"')}</div></details>`:''}
   <div class="modal-actions">${quote?act('Aplicar desconto','quoteDiscount'):act('Continuar para pagamentos','next','app-primary')}</div>`
   stage.querySelector('[name=current]').onchange=e=>{index=o.cars.findIndex(x=>x.id===e.target.value);draw()}
   const original=structuredClone(v)
   $('#info').oninput=e=>{v[e.target.name]=e.target.value;dirty=true}
   const pickMechanic=name=>{v.message=name;v.mechanic=name;v.tech='';dirty=true}
   $('#osMechanic').onchange=e=>pickMechanic(e.target.value)
   bind('newMechanic',()=>pop('Cadastrar mecânico',field('Nome do mecânico','name','','text','required maxlength="80"'),f=>{
    if(!key(f.name))return 'Informe o nome.'
    const names=db.mechanics=mechanicNames()
    const existing=names.find(n=>key(n)===key(f.name))
    if(!existing){registerWorkshopMechanic(f.name);save()}
    pickMechanic(existing||f.name)
    $('#osMechanic').innerHTML=mechanicOptions()
   },'Salvar e selecionar'))
   bind('undo',()=>{o.cars[index]=original;draw()});bind('another',()=>draw(1));if(!quote)bind('next',()=>draw(3))
   if(quote)bind('quoteDiscount',()=>pop('Desconto geral',field('Valor em reais','discount',o.discount||0,'number','min="0" step=".01" required'),f=>{
    if(num(f.discount)>money(totals(o).subtotal+num(o.extra)))return 'Desconto acima do total.'
    o.discount=num(f.discount);dirty=true;update()
   }))
   bind('photos',()=>{let d=pop('Fotos internas','<input type="file" accept="image/*"><div class="pics"></div>')
    const show=()=>{const list=d.querySelector('.pics');list.replaceChildren();(v.photos||[]).forEach((src,i)=>{const img=new Image();img.src=src;const b=document.createElement('button');b.type='button';b.textContent='Remover';b.onclick=()=>{v.photos.splice(i,1);dirty=true;show()};list.append(img,b)})}
    show();d.querySelector('input').onchange=async e=>{try{const img=await createImageBitmap(e.target.files[0]),canvas=document.createElement('canvas'),scale=Math.min(1,900/Math.max(img.width,img.height));canvas.width=img.width*scale;canvas.height=img.height*scale;canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);(v.photos??=[]).push(canvas.toDataURL('image/jpeg',.7));dirty=true;show()}catch{d.querySelector('.err').textContent='Imagem inválida.'}}
    d.addEventListener('close',()=>draw())})
   const line=$('#lineform'),a=line.elements
   a.itemDescription.required=false
   a.itemDescription.setCustomValidity('')
   let selected=null
   function chooseItem(x){
    selected=x;input.value=a.itemDescription.value=x.sku?catalogCaps(x.name):x.name
    a.price.value=x.price;a.kind.value=x.sku?'part':'service'
    syncKind();preview()
   }
   function lookup(){
    const q=key(input.value)
    if(!q||ext()||supplied())return
    if(selected&&key(selected.name)===key(input.value))return selected
    const exact=catalog.find(x=>key(x.name+' · '+(x.sku||x.id))===q||key(x.sku)===q)
    if(exact)return exact
    const matches=catalog.filter(x=>key(x.name)===q&&!!x.sku===(a.kind.value==='part'))
    if(matches.length===1)return matches[0]
   }
   function preview(){$('#preview').textContent='Total do item · '+brl(num(a.qty.value)*num(a.price.value)-num(a.discount.value))}
   const input=a.lookupItem,ext=()=>a.kind.value==='external',supplied=()=>a.kind.value==='customer'

   function externalCatalog(){
    ensureGenericParts()
    // Preços de lançamentos antigos nunca substituem o preço do cadastro.
    const byName=new Map()
    for(const item of [...db.products,...(db.externalParts||[])]){
     const name=key(item.name)
     if(!byName.has(name))byName.set(name,item)
    }
    return [...byName.values()]
   }
   const options=document.createElement('div')
   options.className='optionsOS';options.hidden=true;options.style.cssText='margin:4px 0;gap:3px;max-height:170px'
   const wrapper=document.createElement('div'),label=input.closest('label')
   label.before(wrapper);wrapper.append(label,options)
   function chooseExternal(x){
    input.value=catalogCaps(x.name);a.price.value=supplied()?0:(x.price??'');options.hidden=true;preview()
   }
   function suggest(){
    options.replaceChildren();options.hidden=true
    const q=key(input.value)
    if(!q)return
    for(const x of (ext()||supplied()?externalCatalog():catalog).filter(x=>key(x.name).includes(q)||key(x.sku).includes(q)||(partKey(q)&&partKey(x.name).includes(partKey(q))))){
     const b=document.createElement('button');b.type='button';b.style.padding='8px'
     const label=ext()||supplied()||x.sku?catalogCaps(x.name):x.name
     b.textContent=supplied()||x.price==null?label:label+' · '+brl(x.price)
     b.onclick=()=>ext()||supplied()?chooseExternal(x):chooseItem(x);options.append(b)
    }
    options.hidden=!options.childElementCount
   }
   input.oninput=()=>{
    selected=null;suggest();if(ext()||supplied())return
    let x=lookup();if(x){a.itemDescription.value=x.sku?catalogCaps(x.name):x.name;a.price.value=x.price;a.kind.value=x.sku?'part':'service'}
   }
   input.onfocus=suggest
   function refreshSuppliers(value=a.supplier.value){
    a.supplier.innerHTML='<option value="">Selecione a Auto Peça</option>'+supplierNames().map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('')
    a.supplier.value=value||''
   }
   refreshSuppliers()
   bind('saveSupplier',()=>pop('Cadastrar Auto Peça',field('Nome da Auto Peça','name','','text','required maxlength="100"'),f=>{
    if(!key(f.name))return 'Informe o nome da Auto Peça.'
    const name=supplierNames().find(n=>key(n)===key(f.name))||f.name
    rememberSupplier(name);refreshSuppliers(name);saveCatalog()
   },'Salvar e selecionar'))
   function syncKind(){
    const external=ext(),free=supplied()
    options.hidden=true
    $('#supplierBox').hidden=!external
    a.supplier.disabled=!external
    for(const control of [a.price,a.discount]){
     control.closest('label').hidden=free
     control.disabled=free
     if(free)control.value=0
    }
    $('#preview').hidden=free
    line.querySelector('[data-fn="create"]').hidden=free
    preview()
    input.disabled=false
    input.autocomplete='off'
    input.placeholder=external||free?'Buscar ou digitar uma peça':'Buscar por nome'
    label.querySelector('span').textContent=free?'Nome da peça':external?'Nome da peça externa':'Pesquisar cadastro'
    a.itemDescription.placeholder=external?'Detalhes opcionais':'Pode deixar em branco'
   }
   a.kind.onchange=()=>{selected=null;const x=lookup();if(ext()&&x){input.value=x.name;if(a.itemDescription.value===x.name)a.itemDescription.value=''}syncKind()}
   line.oninput=preview;preview();syncKind();bind('clear',()=>{selected=null;line.reset();syncKind();preview()})
   function saveCatalog(){
    options.hidden=true
    save()
    queue.then(()=>{if(!conflict){render();toast('Cadastro salvo. A OS não foi alterada.')}})
   }
   function newExternal(){
    pop('Cadastrar peça externa',field('Nome','name',input.value,'text','required')+field('Preço','price',a.price.value,'number','min="0" step=".01" required'),f=>{
     if(!f.name)return 'Informe o nome.'
     if(db.products.some(p=>key(p.name)===key(f.name)))return 'Peça já cadastrada. Para alterar o preço, edite a peça no estoque.'
     const x={kind:'external',name:catalogCaps(f.name),price:num(f.price)}
     rememberSupplier(a.supplier.value);refreshSuppliers()
     db.externalParts=[x,...(db.externalParts||[]).filter(y=>key(y.name)!==key(x.name))]
     saveCatalog()
    },'Salvar cadastro')
   }
   bind('create',()=>ext()?newExternal():pop('Cadastrar peça ou serviço',selectField('Tipo','kind',[['part','Peça'],['service','Serviço']],'part')+field('Nome','name','','text','required placeholder="Ex.: jogo de velas"')+field('Estoque inicial','stock',0,'number','min="0"')+field('Preço','price',0,'number','min="0" step=".01" required'),f=>{
    if(!f.name)return 'Informe o nome.'
    if(f.kind==='part'){
     let next=db.products.length+1
     do{f.sku='P-'+String(next++).padStart(5,'0')}while(db.products.some(x=>x.sku?.toUpperCase()===f.sku))
    }
    let x={id:uid(),name:f.kind==='part'?catalogCaps(f.name):f.name,price:num(f.price)}
    if(f.kind==='part')db.products.push(Object.assign(x,{stock:num(f.stock),sku:f.sku,min:1,cost:0,category:'Peças'}));else(db.jobs??=[]).push(x)
    catalog.push(x);saveCatalog()},'Salvar cadastro'))
   line.onsubmit=async e=>{e.preventDefault();if(box.inert)return;const f=val(line),x=lookup()
    if(f.kind==='part'&&!x?.sku)return toast('Selecione uma peça cadastrada pelo nome ou código.')
    let serviceName=''
    if(f.kind==='service'){
     const matches=x&&!x.sku?[x]:serviceMatches(f.lookupItem)
     if(matches.length>1)return toast('Escolha o serviço na lista de resultados.')
     const job=matches[0]
     serviceName=job?.name||f.lookupItem||f.itemDescription
     if(!serviceName)return toast('Pesquise ou digite o nome do serviço.')
     if(job)f.jobId=job.id
    }
    if(supplied()){
     if(!f.lookupItem&&!f.itemDescription)return toast('Informe o nome da peça fornecida pelo cliente.')
     f.price=f.discount=0
     delete f.supplier
    }
    const l={...f,name:ext()||supplied()?([f.lookupItem,f.itemDescription].filter((value,i)=>value&&(!i||key(value)!==key(f.lookupItem))).join(' — ')||'Peça externa'):(serviceName||f.itemDescription||x?.name),id:ext()||supplied()?uid():f.jobId||x?.id||uid(),qty:num(f.qty),price:num(f.price),discount:num(f.discount),vehicle:v.id}
    if(l.kind!=='service')l.name=catalogCaps(l.name)
    if(costLine(l)<0)return toast('O desconto não pode ultrapassar o valor do item.')
    o.items.push(l)
    if(!await commit(null,ext()?l.supplier:null)){o.items.pop();update();return}
    if(ext())refreshSuppliers()
    const kind=a.kind.value
    selected=null;line.reset();a.kind.value=kind;syncKind();preview();list();toast(quote?'Item salvo no orçamento.':'Item salvo na OS.')
   }
   function list(){
    const labels={part:'Peças do estoque',external:'Peças externas',customer:'Peças fornecidas pelo cliente',service:'Serviços'}
    const sums={part:0,external:0,service:0}
    for(const l of o.items){
     if(l.vehicle===v.id&&Object.hasOwn(sums,l.kind))sums[l.kind]=money(sums[l.kind]+costLine(l))
    }
    $('#listed').innerHTML=rows(Object.keys(labels),kind=>{
     if(kind==='customer'){
      const suppliedRows=o.items.map((l,i)=>l.vehicle===v.id&&l.kind===kind?tr(esc(itemDescriptionForPrint(l)),l.qty,act('Remover','drop'+i)):'').filter(Boolean)
      return suppliedRows.length?'<h3>'+labels[kind]+'</h3>'+table(['Descrição','Qtd.',''],suppliedRows):''
     }
     const heading=labels[kind]
     const lines=o.items.map((l,i)=>l.vehicle===v.id&&l.kind===kind?tr(esc(itemDescriptionForPrint(l))+(l.supplier?'<br><small>Auto Peça: '+esc(l.supplier)+'</small>':''),l.qty,brl(l.price),brl(l.discount),brl(costLine(l)),act('Remover','drop'+i)):'').filter(Boolean)
     const subtotal='<div class="item-total'+(kind==='service'?' service-total':'')+'"><span>Subtotal · '+labels[kind]+'</span><strong>'+brl(sums[kind])+'</strong></div>'
     const combined=kind==='external'?'<div class="item-total parts-total"><div>Total de peças<small>Estoque '+brl(sums.part)+' + Externas '+brl(sums.external)+'</small></div><strong>'+brl(money(sums.part+sums.external))+'</strong></div>':''
     return '<h3>'+heading+'</h3><input class="search" type="search" placeholder="Filtrar itens">'+table(['Descrição','Qtd.','Preço','Desconto','Total',''],lines)+subtotal+combined
    })
    $('#listed').querySelectorAll('input').forEach(input=>input.oninput=()=>input.nextElementSibling.querySelectorAll('tbody tr').forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(input.value.toLowerCase())))
    o.items.forEach((l,i)=>bind('drop'+i,async()=>{if(box.inert)return;o.items.splice(i,1);if(!await commit())o.items.splice(i,0,l);list()}));update()
   }list()
  }
  if(s===2&&quote){
   stage.querySelector('[name=extraName]').oninput=e=>{o.extraName=e.target.value;dirty=true}
   stage.querySelector('[name=extra]').oninput=e=>{o.extra=money(num(e.target.value));dirty=true;update()}
  }
  if(s===3&&!quote){
   const payments=db.transactions.filter(t=>t.orderId===o.id)
   stage.innerHTML=`<details><summary>Adicionais da ordem</summary><div class="fields">${field('Descrição do adicional','extraName',o.extraName)+field('Valor adicional (R$)','extra',o.extra||0,'number','min="0" step=".01"')}</div></details>
   <div class="toolbar"><h3>Pagamentos</h3><div class="actions">${act('Aplicar desconto','discount')+act('+ Adicionar pagamento','pay','app-primary')}</div></div>
   ${table(['Forma','Data','Valor','Parcelas'],payments.map(t=>tr(esc(t.method),dateBR(t.date),brl(t.value),t.installments||1)),'Nenhum pagamento registrado.')}
   <div class="summary-strip"><div><small>Peças e serviços</small><strong>${brl(totals(o).subtotal)}</strong></div><div><small>Desconto geral</small><strong>${brl(o.discount)}</strong></div><div><small>Recebido</small><strong>${brl(received(o))}</strong></div><div><small>Falta pagar</small><strong id="balance"></strong></div></div>
   <h3>Encerramento</h3><div class="toolbar">${act('Cancelar OS','cancel','danger')+act('Finalizar OS','finish')+act('Finalizar e entregar','deliver','app-primary')}</div>`
   stage.querySelector('[name=extraName]').oninput=e=>{o.extraName=e.target.value;dirty=true}
   stage.querySelector('[name=extra]').oninput=e=>{o.extra=money(num(e.target.value));dirty=true;update()}
   bind('discount',()=>pop('Desconto geral',field('Valor em reais','discount',o.discount||0,'number','min="0" step=".01" required'),f=>{if(num(f.discount)>money(totals(o).subtotal+num(o.extra)-received(o)))return 'Desconto acima do saldo.';o.discount=num(f.discount);dirty=true;draw()}))
   bind('pay',async()=>{if(due(o)<=0)return toast('Não há saldo a receber.');if(await commit())paymentForm(o.id)})
   bind('cancel',cancel)
   for(const k of ['finish','deliver'])bind(k,async()=>{if(confirm('Fechar a OS e descontar as peças do estoque?')&&await commit(k))viewOrder(o.id)})
  }
  function update(){Object.assign(o,totals(o));$('#grand').textContent=brl(o.total);if($('#balance'))$('#balance').textContent=brl(due(o))}
  update()
  async function commit(mode,supplier){
   if(box.inert)return false
   update()
   if(!o.client||!o.date){draw(0);toast('Selecione o cliente e informe a abertura.');return false}
   if(!o.cars.length){draw(1);toast('Adicione um veículo.');return false}
   if(o.extra<0||due(o)<0){toast('Confira o adicional, o desconto e o saldo.');return false}

   if(quote&&mode)return false
   if(mode&&!finish(o,mode==='deliver')){toast('Estoque insuficiente para finalizar.');return false}
   if(supplier)rememberSupplier(supplier)
   o.car=o.cars[0];o.km=o.car.km;o.tech=o.car.tech;o.internal=o.cars.flatMap(x=>[x.message,x.internal]).filter(Boolean).join('\n')
   storeDocument(o)
   box.inert=true;save();await queue;if(conflict)return false;dirty=false;box.inert=false;render();return true
  }
  function cancel(){
   if(received(o))return toast('Não é possível cancelar uma ordem com recebimentos.')
   if(!confirm('Cancelar esta ordem?'))return
   const saved=find(db.orders,o.id)
   if(saved){saved.cancelled=true;saved.closed=new Date().toLocaleString('pt-BR');save()}
   closeModal();render()
  }
  bind('save',async()=>{if(await commit())(quote?viewQuote:viewOrder)(o.id)})
  bind('print',async()=>{if(await commit())printMenu(o)})
  bind('share',async()=>{if(await commit())shareMenu(o)})
  bind('options',()=>{
   let d=pop('Opções da ordem','<div class="form-grid">'+['Ocorrências','Cadastro do cliente','Veículos do cliente','Ordens do cliente','Listagem de OS','Nova OS','Cancelar OS'].map((t,i)=>act(t,'opt'+i)).join('')+'</div>')
   ;[()=>pop('Ocorrências internas',area('log','Histórico da ordem',o.log),f=>{o.log=f.log;dirty=true},'Aplicar'),()=>draw(0),()=>c?draw(1):draw(0),()=>pop('Ordens do cliente',table(['Ordem','Data','Total'],db.orders.filter(x=>x.client.id===c?.id).map(x=>tr(osNo(x),dateBR(x.date),brl(x.total))))),exit,()=>{if(exit())newOrder()},cancel].forEach((fn,i)=>bind('opt'+i,()=>{d.close();fn()}))
  })
  box.scrollTop=0
 }
 draw(step)
}
let printProfile=connected?{}:(db.printProfile||{})
function pixText(key,merchant,city,amount,no){
 const ascii=(s,n)=>String(s).normalize('NFD').replace(/[^a-zA-Z0-9 ]/g,'').trim().toUpperCase().slice(0,n)
 const field=(id,s)=>id+String(s.length).padStart(2,'0')+s
 const value=money(amount).toFixed(2)
 const name=ascii(merchant,25),town=ascii(city,15)
 if(!name||!town||(!key||normalizePix(pixKind(key),key)!==key)||/[^!-~]/.test(key)||key.length>77||!/^\d{1,10}\.\d{2}$/.test(value)||Number(value)<=0)throw Error('Pix inválido')
 const payload='000201'+field('26',field('00','br.gov.bcb.pix')+field('01',key))+'520400005303986'+field('54',value)+'5802BR'+field('59',name)+field('60',town)+field('62',field('05','OS'+ascii(no,22).replace(/ /g,'')))+'6304'
 let crc=65535
 for(const c of payload){
  crc^=c.charCodeAt(0)<<8
  for(let i=0;i<8;i++)crc=((crc<<1)^((crc&32768)?4129:0))&65535
 }
 return payload+crc.toString(16).toUpperCase().padStart(4,'0')
}
function pixSVG(QR,text){
 const qr=new QR(-1,0)
 qr.addData(text);qr.make()
 const n=qr.getModuleCount()
 let path=''
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))path+='M'+(x+4)+' '+(y+4)+'h1v1h-1z'
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(n+8)+' '+(n+8)+'" width="32mm" height="32mm" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="black" d="'+path+'"/></svg>'
}
const noteStyle=`<style>
#outOS .note{font:10pt/1.08 Arial,sans-serif;color:#000;background:white;print-color-adjust:exact;-webkit-print-color-adjust:exact;overflow-wrap:anywhere}
#outOS .note header{position:relative;text-align:center;padding:0 26mm;min-height:27mm;white-space:pre-line;font-size:9pt;line-height:1.22}
#outOS .note header img{position:absolute;left:1mm;top:0;width:25mm;height:26mm;object-fit:contain}
#outOS .note header b{display:block;font-size:12pt;margin-bottom:1.5mm}
#outOS .note header strong{display:block;font-size:10pt;margin-bottom:1mm}
#outOS .note h2{text-align:center;font-size:14pt;margin:3.5mm 0 4mm;letter-spacing:0}
#outOS .note table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 3mm;font:inherit;color:black}
#outOS .note td{color:black;font:inherit;border:.28mm solid black;white-space:normal;vertical-align:top;padding:.55mm .65mm;text-align:left;background:white}
#outOS .note .right,#outOS .note .numbers td{text-align:right}
#outOS .note .center{text-align:center}
#outOS .note .gray td{background:#e3e3e3}
#outOS .note .band td{background:#bdbdbd;font-weight:bold}
#outOS .note .numbers td:first-child{text-align:left}
#outOS .note .entry:nth-child(even) td{background:#f0eeee}
#outOS .note .compact td{padding:.4mm .55mm}
#outOS .note .vehicle td{padding:1.3mm .65mm}
#outOS .note .vehicle{margin:5mm 0}
#outOS .note .vehicle,.note .keep,.note tr{break-inside:avoid}
#outOS .note .signature td{height:16mm;vertical-align:bottom;text-align:center}
#outOS .note .signature span{display:block;width:83%;margin:auto;border-top:.25mm solid black;padding-top:.6mm}
#outOS .note .end{display:flex;align-items:center;justify-content:space-between;gap:4mm;break-inside:avoid}
#outOS .note .end svg{flex:none}
#outOS .note .notes{white-space:pre-wrap}
</style>`
function a4Note(o,title,qr=''){
 const profile=printProfile,c=o.client
 const resp=esc(profile.responsible||db.name)
 const number=esc(String(o.no).padStart(4,'0'))
 const cars=o.cars||[{...o.car,notes:o.notes||o.issue,km:o.km}]
 const lines=o.cars?o.items:o.items.map(l=>({...l,kind:'part'}))
 if(!o.cars&&(o.service||o.labor))lines.push({kind:'service',name:o.service||'Mão de obra',price:o.labor||0,qty:1})
 const sum=items=>money(items.reduce((a,l)=>a+costLine(l),0))
 const gross=money(lines.reduce((a,l)=>a+l.qty*l.price,0)+num(o.extra))
 const paid=received(o),balance=money(due(o))
 const columns=widths=>'<colgroup>'+widths.map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup>'
 const status=o.quote?'Orçamento':o.cancelled?'Cancelada':o.delivered?'Entregue':o.done?'Finalizada':'Em andamento'
 const header=profile.document||db.contact
 const time=o.opened?.split('T')[1]||''
 const items=(name,arr)=>`<tr class="numbers band"><td>${name}</td><td>Qtd.</td><td>R$ Unitário</td><td>R$ Bruto</td><td>Desconto</td><td>R$ Líquido</td></tr>`+
 arr.map(l=>`<tr class="numbers entry"><td>${esc(itemDescriptionForPrint(l))}</td><td>${esc(l.qty)}</td><td>${brl(l.price)}</td><td>${brl(money(l.qty*l.price))}</td><td>${brl(l.discount)}</td><td>${brl(costLine(l))}</td></tr>`).join('')
 const vehicle=v=>{
  const list=lines.filter(l=>!o.cars||l.vehicle===v.id)
  const parts=list.filter(l=>l.kind!=='service'),jobs=list.filter(l=>l.kind==='service')
  return `<table class="vehicle">${columns([55,15,30])}
   <tr class="gray"><td colspan="3" class="center"><b>${o.quote?'VEÍCULO(S) DESTE ORÇAMENTO':'VEÍCULO(S) DESTA ORDEM DE SERVIÇO'}</b></td></tr>
   <tr class="gray"><td colspan="3"><b>Veículo:<br>${esc([v.model,v.color].filter(Boolean).join(' ').toUpperCase())}</b></td></tr>
   <tr class="gray"><td><b>Placa:<br>${esc(v.plate||'----')}</b></td><td class="right" colspan="2"><b>Marca:<br>${esc(v.brand)}</b></td></tr>
   <tr class="gray"><td colspan="2"><b>Técnico responsável:<br>${resp}</b></td><td class="right"><b>Status:<br>${status}</b></td></tr>
   <tr><td><b>KM:</b><br>${esc(v.km||'---')}</td><td colspan="2" class="notes"><b>Observações:</b><br>${esc(v.notes||'-')}</td></tr>
   </table><table class="compact">${columns([32,8,15,15,15,15])}
   ${items('Produtos',parts)}${items('Serviços',jobs)}
   <tr class="numbers"><td colspan="2" class="right" style="text-align:right"><b>Total em Produtos:</b><br>${brl(sum(parts))}</td><td colspan="2"><b>Total em Serviços:</b><br>${brl(sum(jobs))}</td><td colspan="2"><b>Total do(a) Veículo:</b><br>${brl(sum(list))}</td></tr></table>`
 }
 const payments=db.transactions.filter(t=>t.orderId===o.id)
 return `<article class="note"><header>${db.logo?'<img alt="" src="'+esc(db.logo)+'">':''}<b>${esc(db.name.toUpperCase())}</b><strong>${esc(header)}</strong>${esc([profile.address,profile.phone].filter(Boolean).join('\n'))}</header>
 <h2>${title.toUpperCase()} Nº${number}</h2>
 <table>${columns([30,40,30])}<tr><td>Data / Hora de entrada:<br>${dateBR(o.date)} ${esc(time)}</td><td class="center">Responsável:<br>${resp}</td><td class="right">Data / Hora de saída/entrega:<br>${esc(o.closed||'—')}</td></tr></table>
 <table>${columns([30,30,40])}<tr class="gray"><td colspan="2"><b>Cliente:</b> ${esc(c.name)}</td><td><b>Celular:</b> ${esc(c.whatsapp||c.phone)}</td></tr>
 <tr><td><b>CPF / CNPJ:</b> ${esc(c.doc)}</td><td><b>Telefone:</b> ${esc(c.phone)}</td><td><b>Email:</b> ${esc(c.email)}</td></tr></table>
 ${cars.map(vehicle).join('')}
 ${o.extra?'<div>Adicional · '+esc(o.extraName)+' '+brl(o.extra)+'</div>':''}
 ${o.quote?`<div class="keep"><table><tr class="numbers"><td>Subtotal<br>${brl(gross)}</td><td>Desconto<br>${brl(money(gross-o.total))}</td><td><b>Total do orçamento<br>${brl(o.total)}</b></td></tr></table>`:` <table class="compact">${columns([85,15])}<tr class="band"><td>Pagamentos</td><td class="right">R$ Valor</td></tr>
 ${payments.map(t=>'<tr class="entry"><td>'+esc(t.method)+(t.installments>1?' · '+num(t.installments)+'x':'')+'</td><td class="right">'+brl(t.value)+'</td></tr>').join('')||'<tr><td>—</td><td class="right">'+brl(0)+'</td></tr>'}</table>
 <div class="keep"><table>${columns([25,15,15,15,15,15])}<tr class="numbers"><td style="text-align:right"><b>Totais da Ordem de Serviço:</b></td>
 ${['R$ bruto','R$ desconto','R$ líquido','R$ total já pago','R$ total a pagar'].map((label,i)=>'<td>'+label+'<br><b>'+brl([gross,money(gross-o.total),o.total,paid,balance][i])+'</b></td>').join('')}</tr></table>
`}
 <table class="signature"><tr><td><span>Assinatura do cliente</span></td><td><span>Assinatura do responsável</span></td></tr></table>
 <div class="end"><div>Estamos muito felizes por tê-lo como nosso cliente.<br>Atenciosamente,<br><b>${esc(db.name)}</b>
 ${qr?'<br><b>CHAVE PIX: '+esc(profile.pix)+'</b>':''}</div>${qr}</div></div></article>`
}

function printMenu(o){
 const choice=(group,value,label,checked=false)=>`<label><input type="radio" name="${group}" value="${value}" ${checked?'checked':''}><span>${label}</span></label>`
 const markup=selectField('Documento','title',o.quote?[['quote','Orçamento']]:[['os','Ordem de serviço'],['quote','Orçamento']],o.quote?'quote':'os')+`
 <style>
 .dialog:has(#paperChoice){max-width:720px}
 .printBlocks{border:0;min-width:0;padding:0;margin:20px 0 10px}
 .printBlocks legend{font-size:15px;font-weight:600;margin-bottom:10px}
 .printBlocks>div{display:flex;gap:5px;padding:5px;border:1px solid var(--line);border-radius:12px;background:#101114}
 .printBlocks label{flex:1;display:flex;position:relative;cursor:pointer}
 .printBlocks label:first-child{flex:1.25}
 .printBlocks input{position:absolute;opacity:0;width:1px;height:1px}
 .printBlocks span{display:grid;place-items:center;text-align:center;flex:1;border-radius:8px;padding:12px 8px;font-size:14px;font-weight:600;color:#d6dae2;background:#23252a}
 .printBlocks input:checked+span{background:var(--metal);color:#11151c;box-shadow:0 2px 9px #0005}
 .printBlocks input:focus-visible+span{outline:2px solid white;outline-offset:2px}
 .printBlocks input:not(:checked)+span:hover{background:#363a41}
 @media(max-width:550px){#paperChoice>div{flex-direction:column}.dialog:has(#paperChoice) .modal-actions{flex-wrap:wrap}}
 </style>
 <fieldset class="printBlocks" id="paperChoice"><legend>Qual tamanho de impressão você deseja?</legend><div>
 ${choice('size','thermal','Impressora térmica 58 / 80 mm')}${choice('size','A4','Impressora tamanho A4',true)}${choice('size','duas','A4 – 2 vias')}
 </div></fieldset>
 <fieldset class="printBlocks" id="rollChoice" hidden><legend>Largura do papel térmico</legend><div>${choice('rollWidth','58','58 mm')}${choice('rollWidth','80','80 mm',true)}</div></fieldset>
 <small class="subtle">O formato escolhido também vale para os identificadores, um por veículo.</small>`
 modal('Impressão',markup+'<div class="modal-actions"><button class="button secondary" id="labels">Imprimir identificadores</button><button class="button app-primary" id="printNow">Imprimir</button></div>')
 const format=()=>$('#paperChoice input:checked').value
 $('#paperChoice').onchange=()=>{$('#rollChoice').hidden=format()!=='thermal'}
 async function run(labels){
  const btn=$('#printNow')
  if(btn.disabled)return
  const size=format()==='thermal'?$('#rollChoice input:checked').value:format(),title=o.quote||$('[name=title]').value==='quote'?'Orçamento':'Ordem de serviço'
  const thermal=['58','80'].includes(size),full=!labels&&size==='A4'
  btn.disabled=true
  let output
  try{
   let qr=''
   if(full&&connected){
    await queue
    const [latest]=await api('/rest/v1/oficina_dados?select=revisao,impressao')
    if(conflict||!latest||latest.revisao!==revision){
     toast('Os dados mudaram. Recarregue a página antes de imprimir.')
     return
    }
    printProfile=latest.impressao||{}
   }
   if(full&&title==='Ordem de serviço'&&!o.cancelled&&money(due(o))>0&&printProfile.pix){
    const {default:QR}=await import('./qr.js')
    qr=pixSVG(QR,pixText(printProfile.pix,db.name,printProfile.city,due(o),o.no))
   }
   if(!btn.isConnected)return
   document.getElementById('outOS')?.remove()
   output=document.createElement('div');output.id='outOS'
   output.className=thermal?'roll':size==='duas'?'twice':''
   if(thermal)output.style.width=(Number(size)-7)+'mm'
   const copy=labels?(o.cars||[o.car]).map(v=>'<article class="labelOS"><b>'+osNo(o)+'</b><br>'+esc(o.client.name)+'<br>'+esc(carLabel(v))+'</article>').join(''):full?a4Note(o,title,qr):receipt(o).replace('Ordem de serviço',title)
   output.innerHTML='<style>@media print{@page{size:'+(thermal?'auto;margin:2mm':'A4;margin:10mm')+'}body>*:not(#outOS){display:none!important}#outOS{display:block!important}}</style>'+(full?noteStyle:'')+copy.repeat(size==='duas'?2:1)
   document.body.append(output)
   await Promise.all([...output.querySelectorAll('img')].map(img=>img.decode()))
   if(!btn.isConnected){output.remove();return}
   window.addEventListener('afterprint',()=>output.remove(),{once:true});window.print()
  }catch{output?.remove();toast('Não foi possível preparar a impressão. Confira a logo e a conexão e tente novamente.')}
  finally{btn.disabled=false}
 }
 $('#labels').onclick=()=>run(true);$('#printNow').onclick=()=>run(false)
}
function shareMenu(o){
 modal('Compartilhar pelo WhatsApp',selectField('Documento','title',o.quote?[['quote','Orçamento']]:[['os','Ordem de serviço'],['quote','Orçamento']],o.quote?'quote':'os')+field('WhatsApp com DDD','phone',o.client.whatsapp||o.client.phone,'tel')+'<p>Revise a mensagem no WhatsApp antes de enviar.</p><button class="button app-primary" id="shareNow">Abrir WhatsApp</button>')
 $('#shareNow').onclick=()=>{
  let n=$('[name=phone]').value.replace(/\D/g,'')
  if(n.length===10||n.length===11)n='55'+n
  if(!/^55\d{10,11}$/.test(n))return toast('Informe um número brasileiro com DDD.')
  let doc=document.createElement('div');doc.innerHTML=receipt(o);doc.querySelectorAll('td,th').forEach(x=>x.append(' | '));doc.querySelectorAll('tr,p,h3,.cart-total').forEach(x=>x.append('\n'))
  window.open('https://wa.me/'+n+'?text='+encodeURIComponent(doc.textContent.replace('Ordem de serviço',$('[name=title]').value==='quote'?'Orçamento':'Ordem de serviço')),'_blank','noopener,noreferrer')
 }
}
function serviceMatches(value){
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
 const q=norm(value),jobs=db.jobs||[]
 if(!q)return []
 const exact=jobs.filter(j=>[j.name,j.id,j.name+' · '+j.id].some(t=>norm(t)===q))
 return exact.length?exact:jobs.filter(j=>norm(j.name).includes(q))
}
function itemDescriptionForPrint(l){
 return [itemTitle(l),l.side,l.position,l.kind==='customer'?'Fornecida pelo cliente':''].filter(Boolean).join(' · ')
}
function itemTitle(l){
 if(l.kind!=='service'||(l.name&&l.name!=='Serviço'))return l.name
 const match=find(db.jobs||[],l.id)
 if(match)return match.name
 const results=serviceMatches(l.lookupItem)
 return results.length===1?results[0].name:l.lookupItem||l.name
}
function receipt(o){
 if(!o.cars)return legacyReceipt(o)
 return '<article class="paper"><h3>'+esc(db.name)+'</h3>'+esc(db.contact)+'<p>'+(o.quote?'Orçamento · '+osNo(o):'Ordem de serviço · '+osNo(o)+' · '+(o.cancelled?'Cancelada':o.delivered?'Entregue':o.done?'Finalizada':'Em andamento'))+'<br>Entrada '+dateBR(o.date)+' '+esc(o.opened?.slice(11))+' · '+esc(o.local||'Interno')+(o.closed?' · Fechamento '+esc(o.closed):'')+'</p><b>Cliente</b><p>'+[o.client.name,o.client.phone,o.client.doc,o.client.email].filter(Boolean).map(esc).join(' · ')+'</p>'+o.cars.map(v=>'<b>'+esc(carLabel(v))+'</b><p>'+[v.color,v.km&&v.km+' km'].filter(Boolean).map(esc).join(' · ')+'</p>'+table(['Descrição','Qtd.','Unitário','Desc.','Total'],o.items.filter(l=>l.vehicle===v.id).map(l=>tr(esc(itemDescriptionForPrint(l)),l.qty,brl(l.price),brl(l.discount),brl(costLine(l)))))+'<p style="white-space:pre-wrap">'+[v.notes].filter(Boolean).map(esc).join('\n')+'</p>').join('')+'<p>Adicional '+esc(o.extraName)+' '+brl(o.extra)+' · Desconto geral '+brl(o.discount)+'</p><div class="cart-total">Total <span>'+brl(o.total)+'</span></div><div class="sign">Assinatura do cliente</div><small>Documento sem valor fiscal.</small></article>'
}
function legacyReceipt(o){
 const c=o.client,v=o.car
 return `<article class="paper"><h3>${esc(db.name)}</h3>${esc(db.contact)}
 <p>Ordem de serviço · ${osNo(o)} · ${o.done?'Finalizado':'Em andamento'}<br>Entrada em ${dateBR(o.date)}</p>
 <b>Cliente</b><p>${[c.name,c.phone,c.doc,c.email].filter(Boolean).map(esc).join(' · ')}</p>
 <b>Veículo</b><p>${[carLabel(v),v.year,v.color,o.km&&o.km+' km'].filter(Boolean).map(esc).join(' · ')}</p>
 ${table(['Serviços e peças','Qtd.','Unitário','Subtotal'],[tr('Mão de obra · '+esc(o.service),1,brl(o.labor),brl(o.labor)),...o.items.map(i=>tr(esc(catalogCaps(i.name)),i.qty,brl(i.price),brl(i.qty*i.price)))])}
 <div class="cart-total">Total <span>${brl(o.total)}</span></div>
 <b>Observações</b><p style="white-space:pre-wrap">${esc(o.notes??o.issue??'')}</p>
 <div class="sign">Assinatura do cliente</div><small>Documento sem valor fiscal.</small></article>`
}
function viewOrder(id){
 const o=find(db.orders,id)
 modal(osNo(o),receipt(o)+(o.internal?'<details class="private"><summary>Observação interna · somente o dono</summary><p style="white-space:pre-wrap">'+esc(o.internal)+'</p></details>':'')+
 '<div class="modal-actions">'+(o.done||o.cancelled?'':button('Editar',"newOrder('"+id+"')",'secondary')+button('Encerramento',"newOrder('"+id+"',3)",'secondary'))+button('Imprimir','printMenu(find(db.orders,\''+id+'\'))','secondary')+button('WhatsApp','shareMenu(find(db.orders,\''+id+'\'))','secondary')+button('Pagamentos',"paymentForm('"+id+"')")+'</div>')
 $('.dialog').style.maxWidth='780px'
}
function printOrder(){window.print()}
const received=o=>Math.round(db.transactions.filter(t=>t.orderId===o.id).reduce((sum,t)=>sum+t.value,0)*100)/100
const due=o=>o.cancelled?0:Math.round((o.total-received(o))*100)/100
function paymentStatus(o){
 if(due(o)<=0)return '<span class="tag" style="background:#bbf7d0;color:#14532d;border:1px solid #4ade80">Pago</span>'
 if(received(o)>0)return '<span class="tag" style="background:#fde047;color:#422006;border:1px solid #eab308">Parcial</span>'
 return '<span class="tag" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5">Pendente</span>'
}
function payments(){
 const active=periodRows(db.orders).filter(o=>!o.cancelled&&!o.removedFromPayments)
 const grossReceived=money(active.reduce((s,o)=>s+received(o),0))
 const wages=typeof wageGroups==='function'?generalPay():0
 const removed=filter==='Removidas'
 const list=periodRows(db.orders).filter(o=>!o.cancelled&&!!o.removedFromPayments===removed&&matches(osNo(o),o.client.name,...(o.cars||[o.car]).map(carLabel)))
 return head('Pagamentos','Registre os recebimentos de cada ordem de serviço.')+'<div class="metrics">'+metric('Recebido',brl(grossReceived),'Recebimentos das ordens ativas','$')+metric('A receber',brl(active.reduce((s,o)=>s+due(o),0)),'Saldo das ordens ativas','◷')+metric('Pagamentos gerais',brl(wages),'Mecânicos · pagos e a pagar','−')+metric('Saldo líquido',brl(money(grossReceived-wages)),'Recebido menos pagamentos dos mecânicos','=')+'</div>'+panel('Ordens de serviço','','<div class="toolbar">'+searchBox('Buscar cliente, OS ou placa...')+rowAction(removed?'Voltar para pagamentos':'Removidas',removed?"filter='todos';render()":"filter='Removidas';render()")+'</div>'+table(['Ordem','Cliente','Placa','Total','Recebido','Saldo','Situação',''],list.map(o=>tr(osNo(o),esc(o.client.name),(o.cars||[o.car]).map(v=>esc(v.plate)).join('<br>'),brl(o.total),brl(received(o)),brl(due(o)),paymentStatus(o),'<div class="actions">'+(removed?'':rowAction(due(o)?'Receber':'Histórico',"paymentForm('"+o.id+"')"))+rowAction(removed?'Restaurar':'Remover',"togglePaymentList('"+o.id+"')")+'</div>'))))
}
async function togglePaymentList(id){
 const order=find(db.orders,id)
 if(!order||conflict)return
 const removing=!order.removedFromPayments
 if(removing&&!confirm('Remover '+osNo(order)+' de '+order.client.name+' da lista de pagamentos? A ordem, o saldo e os recebimentos serão mantidos. Você pode restaurá-la em Removidas.'))return
 order.removedFromPayments=removing
 save()
 await queue
 if(!conflict){render();toast(removing?'Ordem removida da lista de pagamentos.':'Ordem restaurada na lista de pagamentos.')}
}
function paymentForm(id){if(find(db.orders,id).cancelled)return toast('Ordem cancelada.')

 const o=find(db.orders,id),balance=due(o)
 modal('Pagamentos · '+osNo(o),'<p>'+esc(o.client.name)+' · '+esc(o.car.plate)+'</p>'+table(['Data','Forma','Valor'],db.transactions.filter(t=>t.orderId===id).map(t=>tr(dateBR(t.date),esc(t.method)+' · '+(t.installments||1)+'x',brl(t.value))),'Nenhum recebimento registrado.')+'<div class="cart-total">Saldo <span>'+brl(balance)+'</span></div>'+(balance?'<form id="pay">'+field('Valor recebido (R$)','value',balance,'number','min="0.01" step="0.01" required max="'+balance+'"')+field('Parcelas','installments',1,'number','required min="1" max="120"')+field('Data do pagamento','date',today(),'date','required')+selectField('Forma de pagamento','method',['Pix','Dinheiro','Débito','Crédito','Transferência','Outro'].map(x=>[x,x]),'Pix')+'<p class="subtle">Registre apenas o valor já recebido. A entrada será lançada no Financeiro.</p>'+formActions('Registrar pagamento')+'</form>':'<p>Sem saldo pendente.</p>')+rowAction('Ver ordem',"viewOrder('"+id+"')"))
 if(balance)$('#pay').onsubmit=async e=>{
  e.preventDefault();let form=e.target,f=Object.fromEntries(new FormData(form)),value=num(f.value)
  if(form.inert||value<=0||value>due(o))return
  form.inert=true;db.transactions.unshift({id:uid(),orderId:id,installments:num(f.installments),desc:osNo(o)+' · '+o.client.name+' · '+f.method,date:f.date,method:f.method,type:'entrada',value})
  save();await queue;if(conflict)return;closeModal();openApp('pagamentos');toast('Recebimento registrado no Financeiro.')
 }
}
start()

