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
const find=(list,id)=>list.find(x=>x.id===id),owner=id=>find(db.customers,id)?.name||'',carLabel=c=>c.plate+' · '+c.model,clean=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),osNo=o=>'OS '+String(o.no).padStart(4,'0')
function customers(){return head('Clientes','Cadastre o responsável pelo veículo.',button('+ Novo cliente','customerForm()'))+panel('Clientes cadastrados','',searchBox('Buscar cliente...')+table(['Nome','Telefone','E-mail','Veículos',''],db.customers.filter(c=>matches(c.name,c.phone,c.email)).map(c=>tr(esc(c.name),esc(c.phone),esc(c.email),db.cars.filter(v=>v.customer===c.id).length,rowAction('Editar',"customerForm('"+c.id+"')")+' '+rowAction('+ Veículo',"carForm('', '"+c.id+"')")))))}
function editForm(title,fields,submit){modal(title,'<form><div class="form-grid">'+fields+'</div>'+formActions()+'</form>');$('.dialog form').onsubmit=e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));for(let k in f)f[k]=f[k].trim();if(submit(f)===false)return;save();closeModal();render();toast('Cadastro salvo.')}}
function customerForm(id){let c=find(db.customers,id)||{};editForm(id?'Editar cliente':'Novo cliente',field('Nome','name',c.name,'text','required')+field('Telefone','phone',c.phone,'tel')+field('E-mail','email',c.email,'email')+field('CPF ou CNPJ (opcional)','doc',c.doc),f=>{if(!f.name)return false;if(id)Object.assign(c,f);else db.customers.push({...f,id:uid()})})}
function selectField(label,name,list,selected,change=''){return '<label><span class="form-label">'+label+'</span><select required class="input" name="'+name+'" onchange="'+change+'"><option value="">Selecione</option>'+list.map(([id,t])=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function carsPage(){return head('Veículos','Consulte o histórico por placa ou proprietário.',button('+ Novo veículo','carForm()'))+panel('Veículos cadastrados','',searchBox('Buscar placa, modelo ou cliente...')+table(['Placa','Marca e modelo','Ano','Cliente','Ordens',''],db.cars.filter(c=>matches(c.plate,c.model,owner(c.customer))).map(c=>tr(esc(c.plate),esc(c.model),esc(c.year),esc(owner(c.customer)),db.orders.filter(o=>o.car.id===c.id).length,rowAction('Editar',"carForm('"+c.id+"')")+' '+rowAction('Histórico',"historyCar('"+c.id+"')")))))}
function historyCar(id){modal('Histórico do veículo',orderTable(db.orders.filter(o=>o.car.id===id)))}
function carForm(id,customer){if(!db.customers.length)return customerForm();let c=find(db.cars,id)||{};editForm(id?'Editar veículo':'Novo veículo',selectField('Cliente','customer',db.customers.map(x=>[x.id,x.name]),c.customer||customer)+field('Placa','plate',c.plate,'text','required maxlength="10"')+field('Marca e modelo','model',c.model,'text','required')+field('Ano','year',c.year,'number','min="1886" max="2100"')+field('Cor','color',c.color),f=>{f.plate=clean(f.plate);if(!f.model||!f.plate||db.cars.some(v=>v.plate===f.plate&&v.id!==id)){toast('Confira o modelo e a placa. A placa deve ser única.');return false}if(id)Object.assign(c,f);else db.cars.push({...f,id:uid()})})}
function ordersPage(){
 let active=db.orders.filter(x=>!x.done)
 return head('Ordens de serviço','Acompanhe os carros da entrada à entrega.',button('+ Nova ordem','newOrder()'))+'<div class="metrics">'+metric('Em aberto',active.length,'Veículos em atendimento','◷')+metric('Concluídas',db.orders.length-active.length,'Ordens finalizadas','✓')+metric('Valor em aberto',brl(active.reduce((s,x)=>s+x.total,0)),'Peças e mão de obra','$')+metric('Peças para repor',low().length,'No mínimo ou abaixo','◈')+'</div>'+panel('Histórico da oficina','', '<div class="toolbar">'+searchBox('Buscar OS, cliente ou placa...')+'<div class="actions">'+['Todas','Abertas','Concluídas'].map((s,i)=>rowAction(s,"filter='"+(i?s:'todos')+"';render()")).join('')+'</div></div>'+orderTable(db.orders.filter(o=>matches(osNo(o),o.client.name,carLabel(o.car))&&(filter==='todos'||o.done===(filter==='Concluídas')))),filter==='todos'?'':tag(filter))
}
function orderTable(list){return table(['Ordem','Cliente','Veículo','Total','Situação',''],list.map(o=>tr('<b>'+osNo(o)+'</b><br>'+dateBR(o.date),esc(o.client.name),esc(carLabel(o.car)),brl(o.total),tag(o.done?'Concluída':'Aberta',o.done?'':'warn'),rowAction('Ver OS',"viewOrder('"+o.id+"')"))),'Nenhuma ordem encontrada. Use “Nova ordem” para iniciar um atendimento.')}
function newOrder(id){
 let o=find(db.orders,id)||{},c=o.client||{},v=o.car||{}
 if(o.done)return
 modal(id?'Editar '+osNo(o):'Nova ordem de serviço','<form id="osform"><div class="form-grid">'+selectField('Cliente','client',[['novo','+ Cadastrar novo cliente'],...db.customers.map(x=>[x.id,x.name])],c.id||'novo','changeClient()')+'<div id="vehicles"></div><div class="full form-grid" id="newclient">'+field('Nome do cliente','name','','text','required')+field('Telefone','phone','','tel')+'</div><div class="full form-grid" id="newcar">'+field('Placa','plate','','text','required')+field('Marca e modelo','model','','text','required')+field('Ano','year','','number','min="1886" max="2100"')+field('Cor','color')+'</div>'+field('Data de entrada','date',o.date||today(),'date','required')+field('Quilometragem','km',o.km,'number','min="0"')+'<label class="full"><span class="form-label">Queixa e diagnóstico</span><textarea class="input" name="issue">'+esc(o.issue)+'</textarea></label>'+field('Serviços realizados ou previstos','service',o.service,'text','required')+field('Mão de obra (R$)','labor',o.labor||0,'number','min="0" step=".01" required')+'</div><h3 style="margin-top:18px">Peças</h3><div id="parts"></div>'+(db.products.length?'<button type="button" class="icon-btn" onclick="addPart()">+ Adicionar peça</button>':'<p class="subtle">Cadastre as peças na aba Estoque de peças. Você pode editar a OS depois.</p>')+'<div class="cart-total">Total <span id="sum"></span></div><small>A baixa no estoque ocorre ao concluir a OS.</small>'+formActions('Salvar ordem')+'</form>')
 $('.dialog').style.maxWidth='780px';changeClient(v.id);(o.items||[]).forEach(i=>addPart(i));$('#osform').oninput=calc;calc();$('#osform').onsubmit=e=>{e.preventDefault();createOrder(e.target,id)}
}
function toggleFields(sel,show){let el=$(sel);el.hidden=!show;el.querySelectorAll('input').forEach(x=>x.disabled=!show)}
function changeClient(selected){
 let id=$('[name=client]').value;toggleFields('#newclient',id==='novo')
 let cars=db.cars.filter(c=>c.customer===id)
 $('#vehicles').innerHTML=selectField('Veículo','car',[...cars.map(c=>[c.id,carLabel(c)]),['novo','+ Cadastrar novo veículo']],selected||cars[0]?.id||'novo',"toggleFields('#newcar',this.value==='novo')")
 toggleFields('#newcar',$('[name=car]').value==='novo')
}
function addPart(item={}){
 let el=document.createElement('div');el.className='partline';el.dataset.price=item.price??'';el.dataset.id=item.id||''
 el.innerHTML=selectField('Peça','part',db.products.map(p=>[p.id,p.name+' · '+brl(p.price)+' · '+p.stock+' un.']),item.id,'calc()')+field('Quantidade','qty',item.qty||1,'number','required min="1" step="1"')+'<button type="button" aria-label="Remover peça" class="icon-btn" onclick="this.parentNode.remove();calc()">×</button>'
 $('#parts').append(el);calc()
}
function lines(){return Array.from(document.querySelectorAll('.partline')).map(el=>{let p=find(db.products,el.querySelector('select').value);return p&&{id:p.id,name:p.name,qty:num(el.querySelector('input').value),price:el.dataset.id===p.id?num(el.dataset.price):p.price}}).filter(Boolean)}
const amount=(labor,items)=>Math.round((labor+items.reduce((s,x)=>s+x.qty*x.price,0))*100)/100
function calc(){$('#sum').textContent=brl(amount(num($('[name=labor]').value),lines()))}
function createOrder(form,id){
 let f=Object.fromEntries(new FormData(form)),items=lines()
 if(!f.service.trim()||f.client==='novo'&&!f.name.trim())return toast('Confira o nome e o serviço.')
 let client=find(db.customers,f.client)||{id:uid(),name:f.name?.trim(),phone:f.phone}
 let car=find(db.cars,f.car)||{id:uid(),plate:clean(f.plate||''),model:f.model?.trim(),year:f.year,color:f.color,customer:client.id}
 if(!car.plate||!car.model||db.cars.some(v=>v.plate===car.plate&&v.id!==car.id))return toast('Confira a placa e o modelo. Se a placa já existe, selecione o veículo cadastrado.')
 if(new Set(items.map(i=>i.id)).size!==items.length)return toast('Ajuste a quantidade em uma única linha por peça.')
 if(f.client==='novo')db.customers.push(client)
 if(f.car==='novo')db.cars.push(car)
 let o={id:id||uid(),no:id?find(db.orders,id).no:db.next++,client:{...client},car:{...car},date:f.date,km:f.km,issue:f.issue,service:f.service,labor:num(f.labor),items,total:amount(num(f.labor),items),done:false}
 if(id)db.orders=db.orders.map(x=>x.id===id?o:x);else db.orders.unshift(o)
 save();query='';filter='todos';render();viewOrder(o.id)
}
function viewOrder(id){
 let o=find(db.orders,id),c=o.client,v=o.car
 modal(osNo(o),'<div class="paper"><h3>'+esc(db.name)+'</h3>'+esc(db.contact)+'<p>Ordem de serviço · '+osNo(o)+' · '+(o.done?'Concluída':'Aberta')+'<br>Entrada em '+dateBR(o.date)+(o.end?' · Conclusão em '+dateBR(o.end):'')+'</p><b>Cliente</b><p>'+[c.name,c.phone,c.doc,c.email].filter(Boolean).map(esc).join(' · ')+'</p><b>Veículo</b><p>'+[carLabel(v),v.year,v.color,o.km&&o.km+' km'].filter(Boolean).map(esc).join(' · ')+'</p><b>Queixa e diagnóstico</b><p style="white-space:pre-wrap">'+esc(o.issue||'—')+'</p>'+table(['Serviços e peças','Qtd.','Unitário','Subtotal'],[tr('Mão de obra · '+esc(o.service),1,brl(o.labor),brl(o.labor)),...o.items.map(i=>tr(esc(i.name),i.qty,brl(i.price),brl(i.qty*i.price)))])+'<div class="cart-total">Total <span>'+brl(o.total)+'</span></div><div class="sign">Assinatura do cliente</div><small>Documento sem valor fiscal.</small></div><div class="modal-actions">'+(o.done?'':button('Editar',"newOrder('"+id+"')",'secondary'))+button('Imprimir / PDF','window.print()','secondary')+(o.done?'':button('Concluir OS',"completeOrder('"+id+"')"))+'</div>')
 $('.dialog').style.maxWidth='730px'
}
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
start()
