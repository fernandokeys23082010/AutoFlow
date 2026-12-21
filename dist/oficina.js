let sessionToken='',revision=0,queue=Promise.resolve(),conflict=false
const connected=!!(SUPA.url&&SUPA.key)
async function api(path,method='GET',body){
 let r=await fetch(SUPA.url+path,{method,headers:{apikey:SUPA.key,...(sessionToken?{Authorization:'Bearer '+sessionToken}:{}),'Content-Type':'application/json',Prefer:'return=representation'},body:body?JSON.stringify(body):undefined})
 if(!r.ok){
 const info=await r.json().catch(()=>({}))
 throw Object.assign(new Error('Falha de acesso'),{code:info.error_code||info.code,status:r.status})
 }
 return r.json()
}
function save(){
 if(!connected){localStorage.setItem('oficina-v1',JSON.stringify(db));return}
 const dados=structuredClone(db)
 queue=queue.then(async()=>{if(conflict)return
 let rows=await api('/rest/v1/oficina_dados'+(revision?'?revisao=eq.'+revision:''),revision?'PATCH':'POST',{dados,revisao:revision+1})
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
 sessionToken=data.access_token
 let [row]=await api('/rest/v1/oficina_dados?select=dados,revisao')
 db=row?.dados||seed();revision=row?.revisao||0;openApp()
 if(!row&&localStorage.getItem('oficina-v1'))modal('Dados locais encontrados','<p>Deseja copiar os registros deste navegador para a conta que acabou de acessar? A cópia local será mantida.</p>'+button('Importar registros','importLocal()')+button('Agora não','closeModal()','secondary'))
 }catch(err){const message=sessionToken?'Login aceito, mas não foi possível carregar os dados da oficina. Tente novamente.':authMessage(err);sessionToken='';if($('#msg'))$('#msg').textContent=message;else toast(message)}
 finally{delete form.dataset.busy}}
function importLocal(){if(revision)return;db=JSON.parse(localStorage.getItem('oficina-v1'));closeModal();save();render()}
function start(){
 if(connected){db=seed();$('#app').innerHTML=`<main class="access"><section><div class="brand"><span class="mark"><i></i><i></i><i></i></span>AutoFlow</div><h1>Sua oficina em perfeito funcionamento.</h1><p>Ordens de serviço, veículos e estoque de peças.</p></section><form onsubmit="login(event)"><h2>Acesse sua oficina</h2><label class="form-label">E-mail</label><input class="input" name="email" type="email" required autocomplete="email"><label class="form-label">Senha</label><input class="input" name="password" type="password" required minlength="8" autocomplete="current-password"><button class="button app-primary wide">Entrar</button><button value="signup" class="button secondary wide">Criar conta</button><button type="button" class="button text-btn wide" onclick="resend(this)">Reenviar confirmação</button><p id="msg" role="status">No primeiro acesso, informe seu e-mail e uma senha com pelo menos 8 caracteres e clique em Criar conta.</p></form></main>`;return}
 openApp(location.hash.slice(5)||'ordens')
}
const find=(list,id)=>list.find(x=>x.id===id),owner=id=>find(db.customers,id)?.name||'',carLabel=c=>c.plate+' · '+[c.brand,c.model].filter(Boolean).join(' '),clean=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),osNo=o=>'OS '+String(o.no).padStart(4,'0')
function customers(){return head('Clientes','Cadastre o responsável pelo veículo.',button('+ Novo cliente','customerForm()'))+panel('Clientes cadastrados','',searchBox('Buscar cliente...')+table(['Nome','Telefone','E-mail','Veículos',''],db.customers.filter(c=>matches(c.name,c.phone,c.email)).map(c=>tr(esc(c.name),esc(c.phone),esc(c.email),db.cars.filter(v=>v.customer===c.id).length,rowAction('Editar',"customerForm('"+c.id+"')")+' '+rowAction('+ Veículo',"carForm('', '"+c.id+"')")))))}
function editForm(title,fields,submit){modal(title,'<form><div class="form-grid">'+fields+'</div>'+formActions()+'</form>');$('.dialog form').onsubmit=e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));for(let k in f)f[k]=f[k].trim();if(submit(f)===false)return;save();closeModal();render();toast('Cadastro salvo.')}}
function customerForm(id){let c=find(db.customers,id)||{};editForm(id?'Editar cliente':'Novo cliente',field('Nome','name',c.name,'text','required')+field('Telefone','phone',c.phone,'tel')+field('E-mail','email',c.email,'email')+field('CPF ou CNPJ (opcional)','doc',c.doc),f=>{if(!f.name)return false;if(id)Object.assign(c,f);else db.customers.push({...f,id:uid()})})}
function selectField(label,name,list,selected,change=''){return '<label><span class="form-label">'+label+'</span><select required class="input" name="'+name+'" onchange="'+change+'"><option value="">Selecione</option>'+list.map(([id,t])=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function carsPage(){return head('Veículos','Consulte o histórico por placa ou proprietário.',button('+ Novo veículo','carForm()'))+panel('Veículos cadastrados','',searchBox('Buscar placa, modelo ou cliente...')+table(['Placa','Marca e modelo','Ano','Cliente','Ordens',''],db.cars.filter(c=>matches(c.plate,c.model,owner(c.customer))).map(c=>tr(esc(c.plate),esc([c.brand,c.model].filter(Boolean).join(' ')),esc(c.year),esc(owner(c.customer)),db.orders.filter(o=>o.car.id===c.id).length,rowAction('Editar',"carForm('"+c.id+"')")+' '+rowAction('Histórico',"historyCar('"+c.id+"')")))))}
function historyCar(id){modal('Histórico do veículo',orderTable(db.orders.filter(o=>o.car.id===id)))}
function carForm(id,customer){if(!db.customers.length)return customerForm();let c=find(db.cars,id)||{};editForm(id?'Editar veículo':'Novo veículo',selectField('Cliente','customer',db.customers.map(x=>[x.id,x.name]),c.customer||customer)+field('Placa','plate',c.plate,'text','required maxlength="10"')+field('Marca','brand',c.brand)+field('Carro / modelo','model',c.model,'text','required')+field('Ano','year',c.year,'number','min="1886" max="2100"')+field('Cor','color',c.color),f=>{f.plate=clean(f.plate);if(!f.model||!f.plate||db.cars.some(v=>v.plate===f.plate&&v.id!==id)){toast('Confira o modelo e a placa. A placa deve ser única.');return false}if(id)Object.assign(c,f);else db.cars.push({...f,id:uid()})})}
function ordersPage(){
 let active=db.orders.filter(x=>!x.done)
 return head('Ordens de serviço','Acompanhe os carros da entrada à entrega.',button('+ Nova ordem','newOrder()'))+'<div class="metrics">'+metric('Em aberto',active.length,'Veículos em atendimento','◷')+metric('Concluídas',db.orders.length-active.length,'Ordens finalizadas','✓')+metric('Valor em aberto',brl(active.reduce((s,x)=>s+x.total,0)),'Peças e mão de obra','$')+metric('Peças para repor',low().length,'No mínimo ou abaixo','◈')+'</div>'+panel('Histórico da oficina','', '<div class="toolbar">'+searchBox('Buscar OS, cliente ou placa...')+'<div class="actions">'+['Todas','Abertas','Concluídas'].map((s,i)=>rowAction(s,"filter='"+(i?s:'todos')+"';render()")).join('')+'</div></div>'+orderTable(db.orders.filter(o=>matches(osNo(o),o.client.name,carLabel(o.car))&&(filter==='todos'||o.done===(filter==='Concluídas')))),filter==='todos'?'':tag(filter))
}
function orderTable(list){return table(['Ordem','Cliente','Veículo','Total','Situação',''],list.map(o=>tr('<b>'+osNo(o)+'</b><br>'+dateBR(o.date),esc(o.client.name),esc(carLabel(o.car)),brl(o.total),tag(o.done?'Finalizado':'Em andamento',o.done?'':'warn'),rowAction('Ver OS',"viewOrder('"+o.id+"')"))),'Nenhuma ordem encontrada. Use “Nova ordem” para iniciar um atendimento.')}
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
function settings(){return head('Configurações','Dados exibidos na impressão da ordem.')+panel('Identificação da oficina','', '<form onsubmit="event.preventDefault();db.name=this.elements.empresa.value;db.contact=this.elements.contato.value;save();render()">'+field('Nome da oficina','empresa',db.name,'text','required')+field('CNPJ, endereço e telefone','contato',db.contact)+'<br><br><button class="button app-primary">Salvar</button></form><br>'+button('Baixar cópia dos dados','backup()','secondary')+(connected?button('Sair','location.reload()','secondary'):'<p>Armazenamento local neste navegador.</p>'))}

function newOrder(id){
 const old=find(db.orders,id)||{}
 if(old.done)return
 let customer=old.client,vehicle=old.car
 modal(id?'Editar '+osNo(old):'Nova ordem de serviço',`
 <div class="stepsOS">${['Cliente','Veículo','Serviço'].map((t,i)=>`<button type="button"><span>${i+1}</span>${t}</button>`).join('')}</div>
 <section id="customerStep">
 <label class="form-label" for="lookup">Procurar cliente</label>
 <input class="input" id="lookup" type="search" placeholder="Nome, telefone, CPF ou CNPJ">
 <div class="optionsOS" id="people"></div>
 <details><summary>+ Cadastrar cliente</summary><form class="form-grid" id="personForm">
 ${field('Nome','name','','text','required')+field('Telefone','phone','','tel')+field('E-mail','email','','email')+field('CPF ou CNPJ','doc')}
 <button class="button app-primary full">Cadastrar e continuar</button></form></details></section>
 <section hidden id="vehicleStep"><h3 id="who"></h3><div id="garage" class="optionsOS"></div>
 <form id="vehicleForm"><h3>Cadastrar veículo</h3><div class="form-grid">
 ${field('Carro / modelo','model','','text','required')+field('Placa','plate','','text','required maxlength="10"')+field('Cor','color','','text','required')+field('Quilometragem (opcional)','km','','number','min="0"')+field('Marca do veículo','brand','','text','required')}
 </div><div class="modal-actions"><button class="button app-primary">Cadastrar e continuar</button></div></form></section>
 <form hidden id="osform"><div id="chosen" class="notice"></div><div class="form-grid">
 ${field('Data de entrada','date',old.date||today(),'date','required')+field('Técnico responsável','tech',old.tech,'text','required')+selectField('Status','state',[['active','Em andamento'],['done','Finalizado']],'active')+field('Quilometragem (opcional)','reading',old.km,'number','min="0"')}
 <label class="full"><span class="form-label">Serviços e diagnóstico</span><textarea class="input" name="service" required>${esc(old.service)}</textarea></label>
 ${field('Mão de obra (R$)','labor',old.labor||0,'number','min="0" step=".01" required')}
 </div><h3>Peças</h3><div id="parts"></div>
 ${db.products.length?'<button type="button" class="icon-btn" onclick="addPart()">+ Adicionar peça</button>':'<p class="subtle">Nenhuma peça cadastrada no estoque.</p>'}
 <div class="cart-total">Total <span id="sum"></span></div>
 <div class="form-grid"><label class="private"><span class="form-label">Observação interna · somente o dono</span><textarea rows="3" name="internal" class="input" placeholder="Não aparece na impressão">${esc(old.internal)}</textarea></label>
 <label><span class="form-label">Observações na nota do cliente</span><textarea rows="3" name="notes" class="input">${esc(old.notes??old.issue)}</textarea></label></div>
 <p class="subtle">Ao finalizar, as peças são descontadas do estoque e a OS fica fechada para edição.</p>
 <div class="modal-actions"><button class="button secondary">Salvar OS</button><button value="print" class="button app-primary">Salvar e imprimir A4</button></div></form>`)
 const box=$('.dialog');box.classList.add('wizard')
 const tabs=[...box.querySelectorAll('.stepsOS button')],pages=[$('#customerStep'),$('#vehicleStep'),$('#osform')]
 function go(index){
  pages.forEach((p,i)=>{p.hidden=i!==index;tabs[i].disabled=i===1&&!customer||i===2&&!vehicle;tabs[i].classList.toggle('current',index===i);tabs[i].onclick=()=>go(i)})
  box.scrollTop=0
 }
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 function options(root,list,label,choose,empty){
  root.replaceChildren()
  if(!list.length)root.textContent=empty
  list.forEach(item=>{let b=document.createElement('button');b.type='button';b.innerHTML=label(item);b.onclick=()=>choose(item);root.append(b)})
 }
 function search(){
  const q=norm($('#lookup').value)
  options($('#people'),db.customers.filter(c=>[c.name,c.doc,c.phone,c.email].some(v=>norm(v||'').includes(q))),c=>'<b>'+esc(c.name)+'</b><small>'+esc(c.phone||c.email||'')+'</small>',pickCustomer,'Nenhum cliente encontrado.')
 }
 function pickCustomer(c){
  if(customer?.id!==c.id)vehicle=null
  customer=c;$('#who').textContent=c.name
  options($('#garage'),db.cars.filter(v=>v.customer===c.id),v=>'<b>'+esc(carLabel(v))+'</b><small>'+esc(v.color)+'</small>',pickVehicle,'Nenhum veículo cadastrado para este cliente.')
  go(1)
 }
 function pickVehicle(v){
  if(vehicle?.id!==v.id)$('#osform').elements.reading.value=v.km||''
  vehicle=v;$('#chosen').textContent=customer.name+' · '+carLabel(v)+' · '+(v.color||'');go(2)
 }
 function values(form){return Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))}
 $('#lookup').oninput=search
 $('#personForm').onsubmit=e=>{e.preventDefault();let c=values(e.target);if(!c.name)return toast('Informe o nome.');c.id=uid();db.customers.push(c);save();search();e.target.reset();pickCustomer(c)}
 $('#vehicleForm').onsubmit=e=>{e.preventDefault();let v=values(e.target);v.plate=clean(v.plate)
 if(!v.model||!v.color||!v.brand||!v.plate)return toast('Confira os dados do veículo.')
 if(db.cars.some(x=>x.plate===v.plate))return toast('Placa já cadastrada. Selecione o veículo no cadastro do proprietário.')
 v.id=uid();v.customer=customer.id;db.cars.push(v);save();e.target.reset();pickCustomer(customer);pickVehicle(v)}
 const form=$('#osform');form.oninput=calc
 form.onsubmit=async e=>{
  e.preventDefault()
  if(form.dataset.busy)return
  const f=values(form),items=lines(),print=e.submitter?.value==='print'
  if(!f.tech||!f.service)return toast('Informe o técnico e o serviço.')
  if(new Set(items.map(i=>i.id)).size!==items.length)return toast('Agrupe as quantidades da mesma peça.')
  let o={id:id||uid(),no:old.no||db.next,client:{...customer},car:{...vehicle},date:f.date,km:f.reading,tech:f.tech,internal:f.internal,notes:f.notes,service:f.service,labor:num(f.labor),items,total:amount(num(f.labor),items),done:false}
  if(o.total<received(o))return toast('O total é inferior ao valor já recebido.')
  if(f.state==='done'&&!settle(o))return toast('Estoque insuficiente. Confira as quantidades.')
  if(id)db.orders=db.orders.map(x=>x.id===id?o:x);else{db.next++;db.orders.unshift(o)}
  if(f.reading!=='')find(db.cars,vehicle.id).km=f.reading
  form.dataset.busy='1';form.inert=true;save();await queue;if(conflict)return
  query='';filter='todos';render();viewOrder(o.id);if(print)printOrder()
 }
 search();(old.items||[]).forEach(i=>addPart(i));calc()
 if(id){pickCustomer(customer);pickVehicle(vehicle)}else go(0)
}
function receipt(o){
 const c=o.client,v=o.car
 return `<article class="paper"><h3>${esc(db.name)}</h3>${esc(db.contact)}
 <p>Ordem de serviço · ${osNo(o)} · ${o.done?'Finalizado':'Em andamento'}<br>Entrada em ${dateBR(o.date)} · Técnico responsável: ${esc(o.tech||'—')}</p>
 <b>Cliente</b><p>${[c.name,c.phone,c.doc,c.email].filter(Boolean).map(esc).join(' · ')}</p>
 <b>Veículo</b><p>${[carLabel(v),v.year,v.color,o.km&&o.km+' km'].filter(Boolean).map(esc).join(' · ')}</p>
 ${table(['Serviços e peças','Qtd.','Unitário','Subtotal'],[tr('Mão de obra · '+esc(o.service),1,brl(o.labor),brl(o.labor)),...o.items.map(i=>tr(esc(i.name),i.qty,brl(i.price),brl(i.qty*i.price)))])}
 <div class="cart-total">Total <span>${brl(o.total)}</span></div>
 <b>Observações</b><p style="white-space:pre-wrap">${esc(o.notes??o.issue??'')}</p>
 <div class="sign">Assinatura do cliente</div><small>Documento sem valor fiscal.</small></article>`
}
function viewOrder(id){
 const o=find(db.orders,id)
 modal(osNo(o),receipt(o)+(o.internal?'<details class="private"><summary>Observação interna · somente o dono</summary><p style="white-space:pre-wrap">'+esc(o.internal)+'</p></details>':'')+
 '<div class="modal-actions">'+(o.done?'':button('Editar',"newOrder('"+id+"')",'secondary')+button('Finalizar',"completeOrder('"+id+"')",'secondary'))+button('Imprimir A4','printOrder()','secondary')+button('Pagamentos',"paymentForm('"+id+"')")+'</div>')
 $('.dialog').style.maxWidth='780px'
}
function printOrder(){window.print()}
const received=o=>Math.round(db.transactions.filter(t=>t.orderId===o.id).reduce((sum,t)=>sum+t.value,0)*100)/100
const due=o=>Math.round((o.total-received(o))*100)/100
function payments(){
 const list=db.orders.filter(o=>matches(osNo(o),o.client.name,carLabel(o.car)))
 return head('Pagamentos','Registre os recebimentos de cada ordem de serviço.')+'<div class="metrics">'+metric('Recebido',brl(db.orders.reduce((s,o)=>s+received(o),0)),'Entradas no financeiro','$')+metric('A receber',brl(db.orders.reduce((s,o)=>s+due(o),0)),'Saldo das ordens','◷')+'</div>'+panel('Ordens de serviço','',searchBox('Buscar cliente, OS ou placa...')+table(['Ordem','Cliente','Placa','Total','Recebido','Saldo','Situação',''],list.map(o=>tr(osNo(o),esc(o.client.name),esc(o.car.plate),brl(o.total),brl(received(o)),brl(due(o)),due(o)?tag(received(o)?'Parcial':'Pendente','warn'):tag('Quitado'),rowAction(due(o)?'Receber':'Histórico',"paymentForm('"+o.id+"')")))))
}
function paymentForm(id){
 const o=find(db.orders,id),balance=due(o)
 modal('Pagamentos · '+osNo(o),'<p>'+esc(o.client.name)+' · '+esc(o.car.plate)+'</p>'+table(['Data','Forma','Valor'],db.transactions.filter(t=>t.orderId===id).map(t=>tr(dateBR(t.date),esc(t.method),brl(t.value))),'Nenhum recebimento registrado.')+'<div class="cart-total">Saldo <span>'+brl(balance)+'</span></div>'+(balance?'<form id="pay">'+field('Valor recebido (R$)','value',balance,'number','min="0.01" step="0.01" required max="'+balance+'"')+field('Data do pagamento','date',today(),'date','required')+selectField('Forma de pagamento','method',['Pix','Dinheiro','Débito','Crédito','Transferência','Outro'].map(x=>[x,x]),'Pix')+'<p class="subtle">Registre apenas o valor já recebido. A entrada será lançada no Financeiro.</p>'+formActions('Registrar pagamento')+'</form>':'<p>Sem saldo pendente.</p>')+rowAction('Ver ordem',"viewOrder('"+id+"')"))
 if(balance)$('#pay').onsubmit=async e=>{
  e.preventDefault();let form=e.target,f=Object.fromEntries(new FormData(form)),value=num(f.value)
  if(form.inert||value<=0||value>due(o))return
  form.inert=true;db.transactions.unshift({id:uid(),orderId:id,desc:osNo(o)+' · '+o.client.name+' · '+f.method,date:f.date,method:f.method,type:'entrada',value})
  save();await queue;if(conflict)return;closeModal();openApp('pagamentos');toast('Recebimento registrado no Financeiro.')
 }
}
start()
