const $=s=>document.querySelector(s), brl=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7), today=()=>new Date().toLocaleDateString('sv-SE'), dateBR=s=>new Date(s+'T12:00:00').toLocaleDateString('pt-BR'), num=n=>Number(n)||0;
const seed=()=>({name:'GarageOS',products:[],customers:[],cars:[],orders:[],sales:[],transactions:[],next:1});
let db=JSON.parse(localStorage.getItem('oficina-v1')||'null')||seed(),page='inicio',cart={},query='',filter='todos',cartCustomer='',cartPayment='Pix',toastTimer;
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3000)}
const menuPaths={
 orcamentos:'M5 2h10l4 4v16H5zM14 2v5h5M9 11h6m-6 4h6m-6 4h3',
 inicio:'M3 10 12 2l9 8v11h-6v-7H9v7H3z',
 ordens:'M8 5H5v17h14V5h-3M8 3h8v4H8zM8 12l1 1 2-2m3 1h2m-8 5 1 1 2-2m3 1h2',
 clientes:'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2a6 5 0 0 1 12 0v2M16 5a4 4 0 0 1 0 7m1 3q5 1 5 6',
 carros:'M3 11l3-6h12l3 6v9h-3v-3H6v3H3zM2 9l2 2h16l2-2M6 14h2m8 0h2',
 mecanicos:'M4 10h16M6 10a6 6 0 0 1 12 0m-6-7v4M7 10a5 5 0 0 0 10 0M3 22q0-5 6-5l3 3 3-3q6 0 6 5',
 produtos:'M2 7l10-5 10 5v10l-10 5-10-5zM2 7l10 5L22 7M12 12v10M7 4.5l10 5v4',
 pecas:'M6 2h12l5 10-5 10H6L1 12zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 servicos:'M21 6l-5 5-3-3 5-5a6 6 0 0 0-8 7L3 17a3 3 0 0 0 4 4l7-7a6 6 0 0 0 7-8Z',
 pagamentos:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4',
 'pagamento-mecanicos':'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21q0-7 10-6m8-3h-3a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-4m3-10v2m0 8v2',
 financeiro:'M3 3v18h18M6 15l5-6 4 3 6-8m-6 0h6v6',
 pdv:'M2 3h3l3 13h11l3-10H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m10 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 vendas:'M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2zM9 9h6m-6 4h6',
 relatorios:'M3 21V11h4v10zM10 21V3h4v18zM17 21V7h4v14z',
 catalogo:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 configuracoes:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m-6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
}
function menuIcon(key){
 return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" style="flex:none;margin:0 2px" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+menuPaths[key]+'"/></svg>'
}
const nav=[['inicio','⌂','Início'],['ordens','▤','Ordens de serviço'],['orcamentos','▧','Orçamentos'],['clientes','♙','Clientes'],['carros','◉','Veículos'],['mecanicos','♟','Mecânicos'],['produtos','◈','Estoque de peças'],['pecas','▦','Peças cadastradas'],['servicos','⚒','Serviços cadastrados'],['pagamentos','◫','Pagamentos'],['pagamento-mecanicos','$','Pagamento dos mecânicos'],['financeiro','$','Financeiro'],['pdv','▦','Venda de peças'],['vendas','▤','Vendas'],['relatorios','▥','Relatórios'],['catalogo','▧','Catálogo'],['configuracoes','⚙','Configurações']];
const titleOf=p=>nav.find(x=>x[0]===p)?.[2]||'Visão geral';
function openApp(p='inicio'){if(!nav.some(n=>n[0]===p))p='inicio';location.hash='app/'+p;showApp(p)}
function showApp(p){page=p;query='';filter='todos';$('#landing').hidden=true;$('#app').hidden=false;render();window.scrollTo(0,0)}
function home(){location.hash='inicio';$('#app').hidden=true;$('#landing').hidden=false;window.scrollTo(0,0)}
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#app/')){const p=location.hash.slice(5);if(nav.some(n=>n[0]===p)&&($('#app').hidden||p!==page))showApp(p)}else if(!$('#app').hidden){openApp()}});
function render(){if(connected&&!sessionToken)return;const content=({inicio:workshopHome,orcamentos:quotesPage,pecas:registeredItems,servicos:registeredItems,pagamentos:payments,'pagamento-mecanicos':mechanicPayments,ordens:ordersPage,carros:carsPage,mecanicos:mechanicsPage,dashboard:dashboard,pdv:pdv,vendas:salesPage,produtos:products,financeiro:finance,clientes:customers,relatorios:reports,catalogo:catalog,configuracoes:settings}[page]||dashboard)();$('#app').innerHTML='<div class="app-shell"><aside class="sidebar" id="sidebar"><a class="brand" href="#app/inicio" onclick="openApp()"><span class="mark"><i></i><i></i><i></i></span><span>GarageOS<span class="brand-dot">.</span><small>OFICINA</small></span></a><div class="workspace"><div id="sidebarLogo" style="flex:none">'+workshopLogo(true)+'</div><div style="min-width:0;overflow-wrap:anywhere"><strong>'+esc(db.name)+'</strong><small>Oficina mecânica</small></div></div><div class="nav-label">GESTÃO COMERCIAL</div>'+nav.map(n=>'<button class="side-link '+(page===n[0]?'active':'')+'" onclick="openApp(\''+n[0]+'\')">'+menuIcon(n[0])+''+n[2]+'</button>').join('')+'</aside><div class="app-main"><header class="app-top"><div><button class="mobile-side-toggle" aria-label="Menu" onclick="document.querySelector(\'.sidebar\').classList.toggle(\'open\')">☰</button><span class="crumb">Gestão / '+titleOf(page)+'</span></div><div class="app-top-right">'+workshopLogo()+'</div></header><main class="app-content">'+periodNotice()+content+'</main></div></div>'}
const head=(t,sub,btn='')=>'<div class="page-head"><div><h1>'+t+'</h1><p>'+sub+'</p></div>'+btn+'</div>', button=(t,action,cls='app-primary')=>'<button class="button '+cls+'" onclick="'+action+'">'+t+'</button>', metric=(t,v,n,ic)=>'<div class="metric"><div class="metric-top"><span>'+t+'</span><span class="metric-icon">'+ic+'</span></div><strong>'+v+'</strong><small>'+n+'</small></div>', panel=(title,sub,body,extra='')=>'<section class="panel"><div class="panel-head"><div><h3>'+title+'</h3>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+extra+'</div>'+body+'</section>', table=(headers,rows,empty='Nenhum registro encontrado.')=>'<div class="table-wrap"><table><thead><tr>'+headers.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.join(''):'<tr><td class="empty" colspan="'+headers.length+'">'+empty+'</td></tr>')+'</tbody></table></div>', tr=(...cells)=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>', tag=(text,cls='')=>'<span class="tag '+cls+'">'+text+'</span>', rowAction=(text,action)=>'<button class="icon-btn" onclick="'+action+'">'+text+'</button>';
const periodDays=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado']
function dayOffset(iso,n){
 const d=new Date(iso+'T12:00:00')
 d.setDate(d.getDate()+n)
 return d.toLocaleDateString('sv-SE')
}
const tabPeriods=new Map()
function periodRule(tab=page){
 return tabPeriods.get(tab)||db.datePeriod||{mode:'all'}
}
function applyPeriod(tab,rule){
 const global=tab==='configuracoes'
 if(global){
  db.datePeriod=rule
  tabPeriods.clear()
 }else if(rule.mode==='default')tabPeriods.delete(tab)
 else tabPeriods.set(tab,rule)
 if(global||tab==='ordens')osDays.clear()
 if(global||tab==='pagamento-mecanicos')wageFilter.from=wageFilter.to=''
}
function periodRange(rule=periodRule(),now=today()){
 const d=new Date(now+'T12:00:00'),month=now.slice(0,8)
 const end=dayOffset(month+'01',new Date(d.getFullYear(),d.getMonth()+1,0).getDate()-1)
 if(rule.mode==='month')return {from:month+'01',to:end}
 if(rule.mode==='half')return d.getDate()<=15?{from:month+'01',to:month+'15'}:{from:month+'16',to:end}
 if(rule.mode==='week'){
  const from=dayOffset(now,-((d.getDay()-Number(rule.start)+7)%7))
  return {from,to:dayOffset(from,(Number(rule.end)-Number(rule.start)+7)%7)}
 }
 return {}
}
function periodLabel(range=periodRange()){
 return range.from?dateBR(range.from)+' a '+dateBR(range.to):'Todas as datas'
}
function inRange(date,r){
 return (!r.from||date>=r.from)&&(!r.to||date<=r.to)
}
function periodRows(rows,r=periodRange()){return r.from||r.to?rows.filter(t=>inRange(t.date,r)):rows}
function dateControl(){
 const tab=page,global=tab==='configuracoes',current=periodRule(tab)
 const text=global?'Delimitante padrão de data':'Período desta aba'
 const options=global?[]:[['default','Usar padrão de Configurações']]
 const selected=global||tabPeriods.has(tab)?current.mode:'default'
 modal(text,'<form id="periodForm">'+selectField('Período','mode',[...options,['all','Todas as datas'],['week','Dias da semana'],['half','15 dias · quinzena atual'],['month','Mês atual']],selected)+'<div id="weekFields" class="form-grid" style="margin-top:16px">'+['start','end'].map((k,i)=>selectField(i?'Até':'De',k,periodDays.map((v,j)=>[String(j),v]),String(current[k]??(i?5:1)))).join('')+'</div><p class="subtle" id="periodPreview" aria-live="polite"></p>'+formActions('Salvar período')+'</form>')
 const form=$('#periodForm'),read=()=>Object.fromEntries(new FormData(form))
 function preview(){
  const choice=read(),rule=choice.mode==='default'?(db.datePeriod||{}):choice
  $('#weekFields').hidden=choice.mode!=='week'
  $('#periodPreview').textContent=({week:'Intervalo semanal mais recente. ',half:'Do dia 1 ao 15 ou do dia 16 ao fim do mês. ',month:'Mês completo. '}[rule.mode]||'')+periodLabel(periodRange(rule))
 }
 form.onchange=preview;preview()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(conflict||form.inert)return
  applyPeriod(tab,read())
  if(global){form.inert=true;save();await queue}
  if(!conflict){closeModal();render();toast(global?'Período padrão salvo.':'Período aplicado nesta aba.')}
 }
}
function periodNotice(){
 if(!['inicio','ordens','orcamentos','pagamentos','pagamento-mecanicos','financeiro','vendas','relatorios','carros','mecanicos'].includes(page))return ''
 let label=periodLabel()
 if(page==='ordens'&&osDays.size)label=osDays.size===1?dateBR([...osDays][0]):osDays.size+' dias selecionados'
 if(page==='pagamento-mecanicos'&&(wageFilter.from||wageFilter.to)){
  const {from,to}=wageFilter
  label=from&&to?periodLabel(wageFilter):from?'A partir de '+dateBR(from):'Até '+dateBR(to)
 }
 return '<div class="toolbar" style="margin-bottom:16px"><span class="subtle">Período · '+label+'</span>'+rowAction('Alterar período','dateControl()')+'</div>'
}
function totalSales(){return periodRows(db.sales).reduce((s,v)=>s+v.total,0)}
function cash(){return totalSales()+db.transactions.reduce((s,t)=>s+(t.type==='entrada'?t.value:-t.value),0)}
function needsRestock(p){return Number(p.stock)<3}
function low(){return db.products.filter(needsRestock)}
function stockStatus(p){
 const state=Number(p.stock)<=0?'zero':needsRestock(p)?'low':'ready'
 const label={zero:'Zerado',low:'Baixo',ready:'Em estoque'}[state]
 return '<span class="tag stock-'+state+'">'+label+'</span>'
}
function restockCard(){
 return `<button type="button" class="metric restock-card" onclick="openApp('produtos')" aria-label="Peças para repor: ${low().length}. Abrir estoque de peças">
 <span class="metric-top"><span>Peças para repor</span><span class="metric-icon" aria-hidden="true">◈</span></span><strong>${low().length}</strong><small>Até 2 unidades</small></button>`
}
function salesRows(list){return list.map(s=>tr('#'+esc(s.id.slice(-5).toUpperCase()),dateBR(s.date),esc(s.client),esc(s.method),brl(s.total),tag('Concluída'),rowAction('Ver','saleDetail(\''+s.id+'\')')))}
function chart(){let vals=[],r=periodRange(),end=r.to||today();for(let iso=r.from||dayOffset(end,-6);iso<=end;iso=dayOffset(iso,1)){vals.push({label:dateBR(iso).slice(0,5),value:db.sales.filter(s=>s.date===iso).reduce((x,s)=>x+s.total,0)})}let max=Math.max(...vals.map(v=>v.value),1);return '<div class="app-chart-wrap" style="overflow:auto"><div class="app-chart" style="min-width:'+vals.length*54+'px">'+vals.map(v=>'<div class="bar-group" title="'+brl(v.value)+'"><div class="bar" style="height:'+Math.max(2,v.value/max*100)+'%"></div><span>'+esc(v.label)+'</span></div>').join('')+'</div></div>'}
function dashboard(){return head('Visão geral','Acompanhe a saúde do seu negócio.',button('+ Nova venda',"openApp('pdv')"))+'<div class="notice">Você está no ambiente de demonstração. Os dados são armazenados neste navegador.</div><div class="metrics">'+metric('Total em vendas',brl(totalSales()),periodRows(db.sales).length+' vendas registradas','▦')+metric('Saldo em caixa',brl(cash()),'Entradas menos saídas','$')+metric('Produtos em estoque',db.products.reduce((s,p)=>s+p.stock,0),'Unidades disponíveis','◈')+metric('Estoque baixo',low().length,'Produtos para repor','!')+'</div><div class="dashboard-grid">'+panel('Desempenho de vendas',periodRange().from?periodLabel():'Últimos 7 dias',chart())+panel('Atenção ao estoque','Produtos próximos do mínimo',low().length?low().map(p=>'<div class="top-product"><span class="product-icon">◈</span><div><strong>'+esc(p.name)+'</strong><small>Reposição até 2 un.</small></div><span class="right">'+tag(p.stock+' un.','warn')+'</span></div>').join(''):'<p class="subtle">Estoque em dia.</p>',rowAction('Ver estoque',"openApp('produtos')"))+'</div>'+panel('Vendas recentes','Últimos registros de vendas',table(['Venda','Data','Cliente','Pagamento','Total','Status',''],salesRows(periodRows(db.sales).slice(0,5))),rowAction('Ver todas',"openApp('vendas')"))}
function searchBox(placeholder){return '<input class="search" placeholder="'+placeholder+'" aria-label="'+placeholder+'" value="'+esc(query)+'" oninput="setQuery(this.value,this.selectionStart)">'}
function setQuery(v,pos){query=v;render();let el=$('.search');if(el){el.focus();el.setSelectionRange(pos,pos)}}
function matches(...v){return v.join(' ').toLowerCase().includes(query.toLowerCase())}
function products(){let list=db.products.filter(p=>matches(p.name,p.sku,p.category)&&(filter==='todos'||(filter==='baixo'&&needsRestock(p))));return head('Estoque de peças','Controle as quantidades e consulte os itens para reposição.',button('+ Nova peça','productForm()'))+'<div class="metrics">'+metric('Peças cadastradas',db.products.length,'Itens no catálogo','◈')+metric('Unidades em estoque',db.products.reduce((s,p)=>s+p.stock,0),'Quantidade disponível','▤')+metric('Valor de custo',brl(db.products.reduce((s,p)=>s+p.stock*p.cost,0)),'Mercadoria em estoque','$')+metric('Estoque baixo',low().length,'Atenção necessária','!')+'</div>'+panel('Lista de peças','', '<div class="toolbar">'+searchBox('Buscar peça ou código...')+'<select class="input" style="width:auto" onchange="filter=this.value;render()"><option value="todos" '+(filter==='todos'?'selected':'')+'>Todos os produtos</option><option value="baixo" '+(filter==='baixo'?'selected':'')+'>Estoque baixo</option></select></div>'+table(['Produto','Código','Categoria','Preço','Estoque','Status','Ações'],list.map(p=>tr('<strong>'+esc(p.name)+'</strong>',esc(p.sku),esc(p.category),brl(p.price),p.stock+' un.',stockStatus(p),'<div class="actions">'+rowAction('Editar',"productForm('"+p.id+"')")+rowAction('Ajustar',"stockForm('"+p.id+"')")+rowAction('Remover',"removeProduct('"+p.id+"')")+'</div>'))))}
function modal(title,content){$('#modal').hidden=false;$('#modal').innerHTML='<section class="dialog" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="panel-head"><h2>'+title+'</h2><button class="close" onclick="closeModal()" aria-label="Fechar">×</button></div>'+content+'</section>';$('#modal').onclick=e=>{if(e.target===$('#modal'))closeModal()};setTimeout(()=>$('#modal input')?.focus(),30)}
function closeModal(){if(conflict)return;document.body.classList.remove('printing');$('#modal').hidden=true;$('#modal').innerHTML=''}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()})
function field(label,name,val='',type='text',opt=''){return '<label><span class="form-label">'+label+'</span><input class="input" name="'+name+'" type="'+type+'" value="'+esc(val)+'" '+opt+'></label>'}
function formActions(text='Salvar'){return '<div class="modal-actions"><button type="button" class="button secondary" onclick="closeModal()">Cancelar</button><button class="button app-primary" type="submit">'+text+'</button></div>'}
function productForm(id){let p=db.products.find(p=>p.id===id)||{};modal(id?'Editar peça':'Nova peça','<form onsubmit="saveProduct(event,\''+(id||'')+'\')"><div class="form-grid">'+field('Nome da peça','name',p.name,'text','required')+field('Categoria','category',p.category,'text','required')+field('Preço de venda (R$)','price',p.price??0,'number','min="0" step="0.01" required')+field('Custo (R$)','cost',p.cost??0,'number','min="0" step="0.01" required')+field('Estoque atual','stock',p.stock??0,'number','min="0" step="1" required')+field('Estoque mínimo','min',p.min??5,'number','min="0" step="1" required')+'</div>'+formActions()+'</form>')}
function saveProduct(e,id){e.preventDefault();let f=new FormData(e.target);let p={id:id||uid(),name:f.get('name').trim(),sku:db.products.find(x=>x.id===id)?.sku||nextSku(),category:f.get('category').trim(),price:num(f.get('price')),cost:num(f.get('cost')),stock:num(f.get('stock')),min:num(f.get('min'))};if(!p.name||!p.sku||!p.category){toast('Preencha todos os campos.');return}if(db.products.some(x=>x.sku.toLowerCase()===p.sku.toLowerCase()&&x.id!==p.id)){toast('Já existe um produto com esse código.');return}if(id)db.products=db.products.map(x=>x.id===id?p:x);else db.products.unshift(p);save();closeModal();render();toast('Item salvo com sucesso.')}
async function removeProduct(id){
 const part=db.products.find(p=>p.id===id)
 if(!part||conflict)return
 if(cart[id])return toast('Retire a peça do carrinho antes de excluir.')
 const open=db.orders.find(o=>!o.done&&!o.cancelled&&o.items?.some(i=>i.id===id&&(!i.kind||i.kind==='part')))
 if(open)return toast('Peça em uso na '+osNo(open)+'. Remova o item da ordem primeiro.')
 if(!confirm('Excluir '+part.name+' ('+part.sku+') do estoque? Preço '+brl(part.price)+'. Saldo atual de '+part.stock+' un. Esta ação não pode ser desfeita.'))return
 db.products=db.products.filter(p=>p.id!==id)
 save()
 await queue
 if(!conflict){render();toast('Peça removida do estoque.')}
}
function stockForm(id){let p=db.products.find(p=>p.id===id);modal('Ajustar estoque','<p>'+esc(p.name)+' — estoque atual: '+p.stock+' unidades.</p><form onsubmit="saveStock(event,\''+id+'\')">'+field('Nova quantidade','stock',p.stock,'number','min="0" step="1" required')+formActions('Atualizar estoque')+'</form>')}
function saveStock(e,id){e.preventDefault();db.products.find(p=>p.id===id).stock=num(new FormData(e.target).get('stock'));save();closeModal();render();toast('Estoque atualizado.')}
function productCards(list,forSale){return '<div class="catalog-grid">'+(list.length?list.map(p=>'<article class="catalog-card"><div class="catalog-visual">'+(p.category==='Calçados'?'◈':p.category==='Acessórios'?'▣':'▧')+'</div><h4>'+esc(p.name)+'</h4><p>'+esc(p.category)+' · '+p.stock+' un.</p><strong class="price">'+brl(p.price)+'</strong>'+(forSale?'<button class="button app-primary small" '+(p.stock<1?'disabled':'')+' onclick="addCart(\''+p.id+'\')">Adicionar</button>':tag(p.stock?'Disponível':'Indisponível',p.stock?'':'out'))+'</article>').join(''):'<p class="empty">Nenhum produto encontrado.</p>')+'</div>'}
function pdv(){let list=db.products.filter(p=>matches(p.name,p.sku,p.category));let items=Object.entries(cart).map(([id,qty])=>({p:db.products.find(p=>p.id===id),qty})).filter(x=>x.p);let sum=items.reduce((a,x)=>a+x.p.price*x.qty,0);return head('Nova venda (PDV)','Selecione produtos e finalize a venda.')+'<div class="pdv-grid">'+panel('Produtos disponíveis','', '<div class="toolbar">'+searchBox('Buscar produto...')+'</div>'+productCards(list,true))+panel('Pedido atual',items.length+' produtos no pedido', (items.length?items.map(x=>'<div class="cart-row"><div><strong>'+esc(x.p.name)+'</strong><br><small>'+brl(x.p.price)+' cada</small></div><div class="cart-qty"><button class="icon-btn" onclick="changeQty(\''+x.p.id+'\',-1)">−</button><span>'+x.qty+'</span><button class="icon-btn" onclick="changeQty(\''+x.p.id+'\',1)">+</button></div><strong>'+brl(x.p.price*x.qty)+'</strong></div>').join(''):'<p class="empty">Adicione produtos para começar.</p>')+'<label class="form-label">Cliente</label><select class="input" onchange="cartCustomer=this.value"><option value="">Consumidor final</option>'+db.customers.map(c=>'<option value="'+c.id+'" '+(cartCustomer===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select><label class="form-label">Forma de pagamento</label><select class="input" onchange="cartPayment=this.value">'+['Pix','Dinheiro','Cartão','Outros'].map(m=>'<option '+(cartPayment===m?'selected':'')+'>'+m+'</option>').join('')+'</select><div class="cart-total"><span>Total</span><span>'+brl(sum)+'</span></div><button class="button app-primary wide" '+(!items.length?'disabled':'')+' onclick="finishSale()">Finalizar venda</button><button class="button secondary wide" style="margin-top:10px" onclick="cart={};render()">Limpar pedido</button>')+'</div>'}
function addCart(id){changeQty(id,1)}function changeQty(id,d){let p=db.products.find(p=>p.id===id);let q=(cart[id]||0)+d;if(q>p.stock){toast('Quantidade indisponível no estoque.');return}if(q<=0)delete cart[id];else cart[id]=q;render()}
function finishSale(){let items=Object.entries(cart).map(([id,qty])=>({p:db.products.find(p=>p.id===id),qty}));if(!items.length)return;if(items.some(x=>!x.p||x.qty>x.p.stock)){toast('Revise a quantidade disponível.');return}let s={id:uid(),date:today(),client:db.customers.find(c=>c.id===cartCustomer)?.name||'Consumidor final',method:cartPayment,items:items.map(x=>({id:x.p.id,name:x.p.name,qty:x.qty,price:x.p.price})),total:Math.round(items.reduce((a,x)=>a+x.p.price*x.qty,0)*100)/100};items.forEach(x=>x.p.stock-=x.qty);db.sales.unshift(s);cart={};cartCustomer='';save();openApp('vendas');toast('Venda registrada e estoque atualizado.')}
function salesPage(){let list=periodRows(db.sales).filter(s=>matches(s.id,s.client,s.method,s.date));return head('Vendas','Consulte o histórico de vendas registradas.',button('+ Nova venda',"openApp('pdv')"))+panel('Histórico de vendas','', '<div class="toolbar">'+searchBox('Buscar venda, cliente ou pagamento...')+'</div>'+table(['Venda','Data','Cliente','Pagamento','Total','Status',''],salesRows(list)))}
function saleDetail(id){let s=db.sales.find(s=>s.id===id);modal('Detalhes da venda','<p>'+dateBR(s.date)+' · '+esc(s.client)+' · '+esc(s.method)+'</p>'+table(['Produto','Qtd.','Subtotal'],s.items.map(i=>tr(esc(i.name),i.qty,brl(i.qty*i.price))))+'<div class="cart-total"><span>Total</span><span>'+brl(s.total)+'</span></div><button class="button secondary wide" onclick="closeModal()">Fechar</button>')}
function oldCustomers(){let list=db.customers.filter(c=>matches(c.name,c.email,c.phone));return head('Clientes','Organize os dados dos seus clientes.',button('+ Novo cliente','customerForm()'))+panel('Clientes cadastrados','', '<div class="toolbar">'+searchBox('Buscar cliente...')+'</div>'+table(['Nome','E-mail','Telefone','Ações'],list.map(c=>tr('<strong>'+esc(c.name)+'</strong>',esc(c.email)||'—',esc(c.phone)||'—',rowAction('Editar',"customerForm('"+c.id+"')")))))}
function oldCustomerForm(id){let c=db.customers.find(c=>c.id===id)||{};modal(id?'Editar cliente':'Novo cliente','<form onsubmit="saveCustomer(event,\''+(id||'')+'\')">'+field('Nome','name',c.name,'text','required')+field('E-mail','email',c.email,'email')+field('Telefone','phone',c.phone,'tel')+formActions()+'</form>')}
function oldSaveCustomer(e,id){e.preventDefault();let f=new FormData(e.target);let c={id:id||uid(),name:f.get('name').trim(),email:f.get('email').trim(),phone:f.get('phone').trim()};if(!c.name)return;if(id)db.customers=db.customers.map(x=>x.id===id?c:x);else db.customers.unshift(c);save();closeModal();render();toast('Cliente salvo.')}
function financeEntries(){
 return [...db.transactions.map((t,index)=>({...t,index,sale:false})),...db.sales.map((s,index)=>({index,sale:true,date:s.date,desc:'Venda #'+s.id.slice(-5).toUpperCase(),type:'entrada',value:s.total,removedFinance:s.removedFinance}))]
}
function monthlyIncome(entries,now=today()){
 const [year,month,day]=now.split('-').map(Number)
 return ['#1745d1','#a38ede','#13927c'].map((color,i)=>{
  const date=new Date(year,month-1-i,1,12)
  const prefix=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'
  const values=Array(i?new Date(year,month-i,0).getDate():day).fill(0)
  for(const t of entries){
   if(t.removedFinance||t.type!=='entrada'||!t.date?.startsWith(prefix))continue
   const j=Number(t.date.slice(8,10))-1
   if(j>=0&&j<values.length)values[j]=money(values[j]+num(t.value))
  }
  return {color,values,prefix,label:date.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}),total:money(values.reduce((s,v)=>s+v,0))}
 })
}
function incomeGraph(entries){
 const range=periodRange()
 const months=monthlyIncome(entries,range.to||today()).filter(m=>!range.from||m.prefix>=range.from.slice(0,8))
 const shown=(m,j)=>inRange(m.prefix+String(j+1).padStart(2,'0'),range)
 const peak=Math.max(1,...months.flatMap(m=>m.values))
 const unit=10**Math.floor(Math.log10(peak/4))
 const top=Math.ceil(peak/4/unit)*unit*4
 const x=d=>92+(d-1)*26,y=v=>194-174*v/top
 const legend=months.map((m,i)=>`<div style="flex:1;min-width:145px;border-left:4px solid ${m.color};padding-left:12px"><span style="text-transform:capitalize;font-size:13px">${m.label}</span><br><strong style="font-size:${i?16:19}px;color:${i?'#333':m.color}">${brl(m.total)}</strong></div>`).join('')
 const grid=[0,1,2,3,4].map(k=>{
  const value=top*k/4,h=y(value)
  return `<path d="M92 ${h}H872" stroke="#e5e7eb"/><text x="82" y="${h+4}" text-anchor="end">${value.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:2})}</text>`
 }).join('')
 const ticks=[1,5,10,15,20,25,31].map(d=>`<text x="${x(d)}" y="217" text-anchor="middle">${d}</text>`).join('')
 const lines=months.map((m,i)=>{
  const coords=m.values.map((v,j)=>shown(m,j)?x(j+1)+','+y(v):'').join(' ')
  return `<polyline points="${coords}" fill="none" stroke="${m.color}" stroke-width="${i?2.5:4}" stroke-linejoin="round" stroke-linecap="round"/>`+m.values.map((v,j)=>(v||j===m.values.length-1)&&shown(m,j)?`<circle cx="${x(j+1)}" cy="${y(v)}" r="${i?3:4.5}" fill="${m.color}" stroke="white"/>`:'').join('')
 }).reverse().join('')
 const hover=Array.from({length:31},(_,j)=>{
  const info=months.map(m=>m.label+' · '+(j<m.values.length&&shown(m,j)?brl(m.values[j]):'—')).join(' | ')
  return `<rect x="${x(j+1)-13}" y="8" width="26" height="193" fill="transparent" data-info="Dia ${j+1} · ${esc(info)}" onpointerenter="showIncomeDay(this)" onclick="showIncomeDay(this)"/>`
 }).join('')
 return panel('Entradas diárias',periodRange().from?'Somente entradas no período selecionado':'Valores em reais por dia do mês · mês atual até hoje',
 `<div style="display:flex;flex-wrap:wrap;gap:16px;margin:18px 0">${legend}</div><div style="overflow:auto"><svg viewBox="0 0 900 230" role="img" aria-label="Entradas diárias por mês" style="display:block;width:100%;min-width:610px;max-height:320px;font-size:12px;fill:#555">${grid}${ticks}${lines}${hover}</svg></div><small id="incomeDay">Passe o cursor ou toque no gráfico para comparar um dia.</small>`)
}
function showIncomeDay(el){$('#incomeDay').textContent=el.dataset.info}
async function toggleFinance(sale,index){
 const t=(sale?db.sales:db.transactions)[index]
 if(!t||conflict)return
 const removing=!t.removedFinance
 if(removing&&!confirm('Remover '+(sale?'venda #'+t.id.slice(-5):t.desc)+' de '+brl(sale?t.total:t.value)+' do Financeiro? Os totais serão recalculados. A venda ou OS original será preservada.'))return
 t.removedFinance=removing
 save();await queue
 if(!conflict){render();toast(removing?'Movimentação removida.':'Movimentação restaurada.')}
}
function finance(){
 const all=periodRows(financeEntries()),active=all.filter(t=>!t.removedFinance),removed=filter==='Removidas'
 const sum=type=>active.reduce((s,t)=>s+(t.type===type?num(t.value):0),0)
 const inflow=sum('entrada'),outflow=sum('saida')
 const list=all.filter(t=>!!t.removedFinance===removed&&matches(t.desc,t.type,t.date)).sort((a,b)=>b.date.localeCompare(a.date))
 const toolbar='<div class="toolbar">'+searchBox('Buscar movimentação...')+rowAction(removed?'Voltar às movimentações':'Removidas',removed?"filter='todos';render()":"filter='Removidas';render()")+'</div>'
 const rows=list.map(t=>tr(dateBR(t.date),esc(t.desc),tag(t.type==='entrada'?'Entrada':'Saída',t.type==='entrada'?'':'out'),'<strong>'+(t.type==='entrada'?'+':'−')+brl(t.value)+'</strong>',rowAction(removed?'Restaurar':'Remover','toggleFinance('+t.sale+','+t.index+')')))
 return head('Financeiro','Acompanhe as movimentações e o fluxo de caixa.',button('+ Nova movimentação','transactionForm()'))+'<div class="metrics">'+metric('Entradas',brl(inflow),'Vendas e outras receitas','+')+metric('Saídas',brl(outflow),'Despesas registradas','−')+metric('Saldo do período',brl(inflow-outflow),'Entradas menos saídas','$')+'</div>'+incomeGraph(active)+panel(removed?'Movimentações removidas':'Movimentações','',toolbar+table(['Data','Descrição','Tipo','Valor','Ações'],rows))
}
function transactionForm(){modal('Nova movimentação','<form onsubmit="saveTransaction(event)">'+field('Descrição','desc','','text','required')+'<label class="form-label">Tipo</label><select class="input" name="type"><option value="entrada">Entrada</option><option value="saida">Saída</option></select>'+field('Valor (R$)','value','','number','min="0.01" step="0.01" required')+field('Data','date',today(),'date','required')+formActions()+'</form>')}
function saveTransaction(e){e.preventDefault();let f=new FormData(e.target);if(!f.get('desc').trim())return;db.transactions.unshift({id:uid(),desc:f.get('desc').trim(),type:f.get('type'),value:num(f.get('value')),date:f.get('date')});save();closeModal();render();toast('Movimentação registrada.')}
function reports(){let by={};periodRows(db.sales).forEach(s=>s.items.forEach(i=>{by[i.name]=(by[i.name]||0)+i.qty}));let entries=Object.entries(by).sort((a,b)=>b[1]-a[1]);return head('Relatórios','Indicadores para analisar sua operação.',button('Exportar vendas CSV','exportSales()','secondary'))+'<div class="metrics">'+metric('Faturamento',brl(totalSales()),'Vendas no período','$')+metric('Ticket médio',brl(periodRows(db.sales).length?totalSales()/periodRows(db.sales).length:0),'Por venda','▥')+metric('Total de vendas',periodRows(db.sales).length,'Pedidos concluídos','▦')+metric('Clientes cadastrados',db.customers.length,'Base atual','♙')+'</div><div class="dashboard-grid">'+panel('Vendas por dia',periodRange().from?periodLabel():'Últimos 7 dias',chart())+panel('Produtos mais vendidos','Quantidade acumulada',entries.length?entries.map(i=>'<div class="top-product"><span class="product-icon">◈</span><strong>'+esc(i[0])+'</strong><span class="right">'+i[1]+' un.</span></div>').join(''):'<p>Sem vendas.</p>')+'</div>'}
function exportSales(){let lines=[['ID','Data','Cliente','Pagamento','Total'],...periodRows(db.sales).map(s=>[s.id,s.date,s.client,s.method,s.total.toFixed(2).replace('.',',')])];let csv='\uFEFF'+lines.map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(';')).join('\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='garageos-vendas.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Relatório exportado.')}
function catalog(){return head('Catálogo digital','Visualize os produtos disponíveis e seus preços.')+panel('Vitrine de produtos','Prévia do catálogo', '<div class="toolbar">'+searchBox('Buscar produto...')+'</div>'+productCards(db.products.filter(p=>matches(p.name,p.category)),false))}

function nextSku(){let n=db.products.length+1,sku;do{sku='P-'+String(n++).padStart(5,'0')}while(db.products.some(p=>p.sku?.toUpperCase()===sku));return sku}

function registeredItems(){
 const jobs=page==='servicos'
 const entries=(list,source)=>list.map((item,index)=>({item,index,source}))
 const all=jobs?entries(db.jobs||[],'Serviço'):[...entries(db.products,'Estoque'),...entries(db.externalParts||[],'Auto Peça')]
 const visible=all.filter(({item,source})=>(jobs||filter==='todos'||filter===source)&&matches(item.name,item.sku,item.category,source))
 visible.sort((a,b)=>a.item.name.localeCompare(b.item.name,'pt-BR'))
 const buttons=jobs?button('+ Novo serviço','registerItem(true)'):'<div class="actions">'+button('+ Peça de Auto Peça','registerItem(false)','secondary')+button('+ Peça do estoque','productForm()')+'</div>'
 const filters=jobs?'':'<select aria-label="Origem da peça" class="input" style="width:auto" onchange="filter=this.value;render()">'+[['todos','Todas as origens'],['Estoque','Estoque'],['Auto Peça','Auto Peça']].map(([value,label])=>'<option value="'+value+'" '+(filter===value?'selected':'')+'>'+label+'</option>').join('')+'</select>'
 const rows=visible.map(({item,index,source})=>{
  const stock=source==='Estoque'
  const edit=rowAction('Editar',stock?'productForm(db.products['+index+'].id)':'registerItem('+jobs+','+index+')')
  const remove=rowAction('Remover',stock?'removeProduct(db.products['+index+'].id)':'removeRegisteredItem('+jobs+','+index+')')
  const actions='<div class="actions">'+edit+remove+'</div>'
  return jobs?tr(esc(item.name),brl(item.price),actions):tr(esc(item.name),tag(source),stock?esc(item.stock)+' un.':'—',brl(item.price),actions)
 })
 return head(titleOf(page),jobs?'Consulte e edite os serviços disponíveis na ordem de serviço.':'Consulte as peças do estoque e as cadastradas em Auto Peça.',buttons)+panel(jobs?'Lista de serviços':'Lista de peças','',
 '<div class="toolbar">'+searchBox(jobs?'Buscar serviço...':'Buscar peça ou código...')+filters+'</div>'+table(jobs?['Serviço','Preço','Ações']:['Peça','Origem','Estoque','Preço','Ações'],rows))
}
function registerItem(job,index){
 const list=job?(db.jobs??=[]):(db.externalParts??=[])
 const item=list[index]
 const title=job?(item?'Editar serviço':'Novo serviço'):(item?'Editar peça externa':'Nova peça externa')
 editForm(title,field(job?'Nome do serviço':'Nome da peça','name',item?.name||'','text','required placeholder="'+(job?'Mão de obra, retífica, limpeza de bicos':'Filtro de óleo')+'"')+field('Preço (R$)','price',item?.price??0,'number','min="0" step=".01" required'),f=>{
  const same=x=>x.name.trim().localeCompare(f.name,'pt-BR',{sensitivity:'base'})===0
  if(!f.name||list.some(x=>x!==item&&same(x))||(!job&&db.products.some(same))){toast('Informe um nome que ainda não esteja cadastrado.');return false}
  const values={name:f.name,price:num(f.price)}
  if(item)Object.assign(item,values)
  else list.push({...values,...(job?{id:uid()}:{kind:'external'})})
 })
}

async function removeRegisteredItem(job,index){
 const list=job?db.jobs:db.externalParts
 const item=list?.[index]
 if(!item||conflict)return
 const source=job?'Serviço':'Auto Peça'
 if(!confirm('Remover '+item.name+' ('+source+' · '+brl(item.price)+') do cadastro? As ordens já lançadas serão mantidas.'))return
 list.splice(index,1)
 save()
 render()
 await queue
 if(!conflict)toast('Cadastro removido.')
}

function workshopLogo(sidebar=false){
 if(sidebar)return db.logo?'<img src="'+esc(db.logo)+'" alt="Logo da oficina" style="display:block;width:38px;height:38px;object-fit:contain;border-radius:7px;background:white">':'<span>'+esc(db.name.slice(0,1).toUpperCase())+'</span>'
 return db.logo?'<img src="'+esc(db.logo)+'" alt="Logo da oficina" style="display:block;width:auto;max-width:min(28vw,150px);height:46px;object-fit:contain">':'<span class="avatar">'+esc(db.name.slice(0,1).toUpperCase())+'</span>'
}
function logoControls(){
 return `<div class="actions" style="align-items:center;margin-bottom:20px" id="logoControls">
 ${workshopLogo()}
 <input id="logoFile" type="file" hidden accept="image/png,image/jpeg,image/webp" onchange="uploadWorkshopLogo(this)">
 <button type="button" class="button secondary" onclick="document.getElementById('logoFile').click()">${db.logo?'Trocar':'Adicionar'} logo</button>
 ${db.logo?'<button type="button" class="icon-btn" onclick="if(confirm(\'Remover a logo da oficina?\'))setWorkshopLogo(null)">Remover logo</button>':''}
 <small>PNG, JPG ou WebP · até 10 MB</small></div>`
}
async function setWorkshopLogo(src){
 const old=db.logo
 if(src)db.logo=src
 else delete db.logo
 try{save();await queue}catch{db.logo=old;toast('Não foi possível salvar a logo.');return}
 if(conflict)return
 const header=$('.app-top-right'),controls=$('#logoControls')
 if(header)header.innerHTML=workshopLogo()
 const sidebar=$('#sidebarLogo')
 if(sidebar)sidebar.innerHTML=workshopLogo(true)
 if(controls)controls.outerHTML=logoControls()
 toast(src?'Logo salva.':'Logo removida.')
}
async function uploadWorkshopLogo(input){
 const file=input.files[0]
 if(!file)return
 input.value=''
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10485760)return toast('Escolha um PNG, JPG ou WebP de até 10 MB.')
 let bitmap
 try{
  bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),ratio=Math.min(1,600/bitmap.width,300/bitmap.height)
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio))
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  await setWorkshopLogo(canvas.toDataURL('image/webp',.92))
 }catch{toast('Não foi possível ler a imagem. Escolha outro arquivo.')}
 finally{bitmap?.close()}
}

function workshopHome(){
 const icons={
  clientes:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2M16 4a4 4 0 0 1 0 7m2 3q4 1 4 6"/>',
  carros:'<path d="M3 11l2.6-6h12.8l2.6 6M2 9l2 1h16l2-1M3 11v9h3v-3h12v3h3v-9M6 14h2m8 0h2M6 17H3m15 0h3"/>',
  produtos:'<path d="M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5m-10 5v10M7 4.5l10 5V14"/>',
  ordens:'<rect x="4" y="4" width="16" height="18" rx="3"/><rect x="8" y="2" width="8" height="5" rx="1" fill="white"/><path d="M8 12h8m-8 5h6"/>'
 }
 const open=periodRows(db.orders).filter(o=>!o.removedFromHistory&&!o.cancelled&&!o.done).length
 const tile=(key,count,label)=>`<button class="home-tile" onclick="openApp('${key}')"><span class="home-icon"><svg width="28" height="28" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">${icons[key]}</svg></span><strong>${titleOf(key)}</strong><em>${count}</em><small>${label}</small></button>`
 return `<style>


 .app-main:has(.home-grid){background:#0d0e11}
 .app-main:has(.home-grid) .app-top{background:#131417;border-bottom:1px solid #2d323a}
 .app-main:has(.home-grid) .crumb{color:#c5cad2}
 .home-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;max-width:1220px;margin:6px auto;padding:clamp(20px,3.4vw,48px);color:#f1f6fe;background:radial-gradient(ellipse at 94% 8%,#afb4bc14,transparent 39%),linear-gradient(145deg,#1d2025,#141519 80%);border:1px solid #3e434b;border-radius:21px;box-shadow:0 24px 55px #0006;position:relative}
 .home-grid:before{content:"";position:absolute;top:0;left:6%;width:88%;height:2px;background:linear-gradient(90deg,transparent,#b4b9c1,transparent)}
 .home-grid .home-heading,.home-new,.home-grid h2{grid-column:1/-1}
 .home-grid .home-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
 .home-grid h1{font:700 13px/1.5 monospace;text-transform:uppercase;letter-spacing:.14em;margin:0;overflow-wrap:anywhere;color:#cbd0d8}
 .home-grid time{font-size:13px;color:#babfc7;text-transform:capitalize}
 .home-grid button{font:inherit;cursor:pointer;text-align:left;transition:box-shadow .2s,transform .2s,border-color .2s}
 .home-grid button:focus-visible{outline:3px solid #e1e6ee;outline-offset:4px}
 .home-grid .home-new{background:none;color:#f4f9ff;display:flex;flex-direction:column;align-items:flex-start;gap:26px;justify-content:center;min-height:190px;border:none;position:relative;padding:0}
 .home-grid .home-new b{background:linear-gradient(115deg,#f6f8fb,#d4d9df 44%,#a3abb5);color:#131820;font:700 15px/48px Arial;border-radius:26px;padding:0 24px;box-shadow:0 6px 24px #b9bec627;order:2}
 .home-new strong{font-size:clamp(32px,3.55vw,54px);letter-spacing:-.045em;line-height:1.09;max-width:57%}
 .home-new strong span{color:#d7dce4}
 .home-new svg{position:absolute;right:0;width:40%;max-height:100%;color:#d5dae2;filter:drop-shadow(0 6px 6px #0005)}
 .home-grid h2{font-size:21px;letter-spacing:-.02em;margin:14px 0 0;color:#f4f9ff}
 .home-grid .home-tile{background:linear-gradient(110deg,#242226,#191a1e);color:#f4f9ff;border:1px solid #585d65;border-radius:16px;padding:22px;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:4px 16px;box-shadow:0 9px 19px -7px #0009,inset 0 1px #ffffff05}
 .home-grid .home-icon{grid-column:1;grid-row:1/3;display:flex}
 .home-grid .home-icon svg{color:#c9ced6;background:#9ea3ab30;border-radius:13px;padding:11px;width:48px;height:48px}
 .home-tile strong{font-size:18px;letter-spacing:-.02em;line-height:1.3}
 .home-tile small{font-size:14px;color:#c0c5cd}
 .home-tile em{grid-column:3;grid-row:1/3;font:700 30px/1 Arial;color:#d4d9e1}
 @media(hover:hover){.home-grid button.home-tile:hover{transform:translateY(-2px);box-shadow:0 14px 24px -9px #000b;background-color:#1e232b!important;border-color:#c4c9d1;color:white}
 .home-grid .home-new:hover b{box-shadow:0 6px 30px #d7dce455}}
 @media(max-width:800px){.home-grid{grid-template-columns:1fr;gap:13px}.home-grid .home-tile{padding:16px;gap:4px 12px}.home-tile strong{font-size:16px}.home-tile small{font-size:13px}}
 @media(max-width:560px){.home-grid .home-new{gap:16px;align-items:center;text-align:center;padding-top:10px}.home-new svg{position:static;width:78%;max-width:250px}.home-new strong{max-width:none;font-size:30px}.home-grid .home-heading{justify-content:center}.home-grid .home-tile{padding:13px;gap:4px 9px}.home-grid .home-icon svg{width:38px;height:38px;padding:8px}.home-tile em{font-size:24px}}
 @media(prefers-reduced-motion:reduce){.home-grid button{transition:none;transform:none!important}}
 </style><div class="home-grid"><div class="home-heading"><h1>${esc(db.name)}</h1><time>${new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})}</time></div>
 <button class="home-new" onclick="newOrder()"><strong>Criar nova <span>ordem de serviço</span></strong><b>＋ Nova OS</b>
 <svg xmlns="http://www.w3.org/2000/svg" viewBox="8 26 494 192" aria-hidden="true">
 <defs>
 <radialGradient id="carShade"><stop stop-color="#000" stop-opacity=".88"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
 <filter id="gunmetal" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".46 .44 .065 0 0 .465 .455 .075 0 0 .47 .465 .09 0 0 0 0 0 1 0"/></filter>
 <clipPath id="lancerOutline"><path d="M24 187Q23 160 26 140L35 139 39 129 38 121 48 117Q60 102 99 98L128 92 133 87Q134 78 149 77Q195 48 213 45Q305 31 357 35Q398 35 428 64L469 64Q477 65 475 84L467 85 474 89 478 105 481 129Q491 136 481 173L471 179Q467 201 452 201L435 201Q422 198 415 187L282 196Q272 214 254 214L237 214Q225 211 220 199L119 199Q114 207 105 207L79 207Q70 205 64 195L24 192Z M431 65L454 82Q463 83 461 68Z" clip-rule="evenodd"/></clipPath>
 </defs>
 <ellipse cx="255" cy="199" rx="245" ry="17" fill="url(#carShade)"/>
 <defs><image id="lancerPhoto" width="517" height="218" href="data:image/webp;base64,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"/></defs>
 <clipPath id="lancerRims"><ellipse cx="254" cy="170" rx="24" ry="35"/><ellipse cx="450" cy="165" rx="15" ry="28"/></clipPath>
 <g clip-path="url(#lancerOutline)"><use href="#lancerPhoto" filter="url(#gunmetal)"/><use href="#lancerPhoto" clip-path="url(#lancerRims)"/></g>
 </svg></button>
 <button class="home-tile" style="grid-column:1/-1" onclick="newQuote()"><span class="home-icon">${menuIcon('orcamentos')}</span><strong>Novo orçamento</strong><small>Estimar peças e serviços</small><em aria-hidden="true">＋</em></button>
 <h2>Acesso rápido</h2>
 ${tile('clientes',db.customers.length,db.customers.length===1?'cliente cadastrado':'clientes cadastrados')}
 ${tile('carros',db.cars.length,db.cars.length===1?'veículo cadastrado':'veículos cadastrados')}
 ${tile('produtos',db.products.length,db.products.length===1?'peça cadastrada':'peças cadastradas')}
 ${tile('ordens',open,open===1?'ordem em aberto':'ordens em aberto')}</div>`
}

const payStyle=`<style>
.pay-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:16px;margin-bottom:16px}
.pay-card{display:flex;flex-direction:column;gap:16px;min-width:0}
.pay-card .pay-name,.pay-summary,.pay-stat{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.pay-card h3{font-size:19px;overflow-wrap:anywhere;margin:0}
.pay-card small,.pay-editor small{color:#444;font-size:13px}
.pay-stat{border-top:1px solid #bdbdbd;padding-top:14px;margin-top:auto}
.pay-stat strong{font-size:24px;font-variant-numeric:tabular-nums}
.pay-summary{background:#101010;color:white;padding:18px 22px;border-radius:12px;margin-top:18px}
.pay-summary strong{font-size:22px}
.pay-editor{display:grid;gap:14px}
.pay-editor .pay-result{background:#d3d3d3;border-radius:10px;padding:15px}
.pay-editor .pay-result b{display:block;font-size:22px}
.pay-editor [hidden]{display:none!important}
.pay-editor .dates{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.pay-editor .dates label{min-width:0}
.pay-add{font-size:27px;padding:8px;min-width:48px}
</style>`
let wageFilter={person:'',from:'',to:''}
function payNames(){return mechanicNames()}
function mechanicSelect(selected,onchange='',names=payNames()){
 return '<label><span class="form-label">Mecânico</span><select class="input" name="mechanic" onchange="'+onchange+'"><option value="">Todos os mecânicos</option>'+names.map(n=>'<option value="'+esc(n)+'" '+(osNorm(n)===osNorm(selected)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>'
}
function wageGroup(name,range={}){
 if(!range.from&&!range.to)range=periodRange()
 const same=p=>osNorm(p.name)===osNorm(name)
 const prior=(db.mechanicPayments||[]).filter(same)
 const rule=(db.payRules||[]).find(p=>same(p)&&p.mode!=="pending")||prior.find(p=>p.mode==='percent')
 const orders=[]
 let count=0
 for(const o of db.orders){
  if(o.cancelled||o.removedFromHistory||o.removedFromPayments||o.total<=0||money(due(o))>0||received(o)<=0)continue
  if((db.wageSettlements||[]).some(p=>same(p)&&p.orders.some(r=>r.id===o.id)))continue
  if((range.from&&o.date<range.from)||(range.to&&o.date>range.to))continue
  let amount=0
  for(const v of o.cars||[o.car]){
   if(!v||osNorm(v.mechanic||v.message||v.tech||(!o.cars?o.tech:''))!==osNorm(name))continue
   const labor=o.cars?laborTotal({...o,items:o.items.filter(l=>l.vehicle===v.id)}):laborTotal(o)
   if(labor>0){amount=money(amount+labor);count++}
  }
  if(amount>0)orders.push({id:o.id,no:o.no,amount})
 }
 const base=money(orders.reduce((s,r)=>s+r.amount,0))
 const value=!count||!rule?0:rule.mode==='percent'?money(base*rule.rate/100):rule.value
 return {name,count,base,value,orders,rule}
}
function wageVisible(name){
 return !(db.payRules||[]).some(r=>r.hidden&&osNorm(r.name)===osNorm(name))
}
async function removeWageCard(index){
 const name=payNames()[index]
 if(!name||conflict||!wageVisible(name))return
 if(!confirm('Remover '+name+' desta aba? Os valores pendentes sairão dos totais até você adicionar o mecânico novamente pelo botão +. O cadastro, as OS e os acertos anteriores serão mantidos.'))return
 const rule=(db.payRules??=[]).find(r=>osNorm(r.name)===osNorm(name))
 if(rule)rule.hidden=true
 else db.payRules.push({name,mode:'pending',hidden:true})
 wageFilter.person=''
 save();await queue
 if(!conflict){render();toast('Bloco removido. Use + para adicioná-lo novamente.')}
}
function wageGroups(){
 return payNames().filter(wageVisible).map(name=>wageGroup(name))
}
function generalPay(){
 return money([...wageGroups(),...periodRows(db.wageSettlements||[])].reduce((s,g)=>s+g.value,0))
}
function wageDates(){
 return wageFilter.from||wageFilter.to?wageFilter:periodRange()
}
function changeWageDate(input){
 const {from='',to=''}=wageDates()
 wageFilter={person:wageFilter.person,from,to,[input.name]:input.value}
 render()
}
function mechanicPayments(){
 const dates=wageDates()
 const names=payNames()
 if(wageFilter.person&&(!names.includes(wageFilter.person)||!wageVisible(wageFilter.person)))wageFilter.person=''
 const groups=wageFilter.person?[wageGroup(wageFilter.person,wageFilter)]:wageGroups().map(g=>wageGroup(g.name,wageFilter))
 const add='<button class="button app-primary pay-add" title="Acrescentar mecânico" aria-label="Acrescentar mecânico" onclick="wageEditor()">+</button>'
 const filters='<div class="panel toolbar" style="align-items:end;margin-bottom:16px">'+mechanicSelect(wageFilter.person,'wageFilter.person=this.value;render()',names.filter(wageVisible))+field('Abertura da OS · de','from',dates.from||'','date','onchange="changeWageDate(this)"')+field('Até','to',dates.to||'','date','onchange="changeWageDate(this)"')+rowAction('Limpar filtros',"wageFilter={person:'',from:'',to:''};render()")+'</div>'
 const cards=groups.map(g=>{
  const i=names.indexOf(g.name),rule=g.rule
  const mode=!rule?'Defina a porcentagem ou o valor fixo':rule.mode==='percent'?rule.rate+'% da mão de obra':'Valor fixo por acerto · '+brl(rule.value)
  return `<article class="panel pay-card">
   <div class="pay-name"><h3>Pagamento de ${esc(g.name)}</h3><div style="display:flex;gap:8px;flex-wrap:wrap">${rowAction('Configurar','wageEditor('+i+')')}${rowAction('Remover','removeWageCard('+i+')')}</div></div>
   <div class="pay-name"><span>Carros a pagar</span><strong>${g.count}</strong></div>
   <div class="pay-name"><span>Mão de obra das OS pagas</span><strong>${brl(g.base)}</strong></div>
   <small>${mode}</small>
   <div class="pay-stat"><b>Total a pagar</b><strong>${rule?brl(g.value):'A definir'}</strong></div>
   ${g.value>0?button('Marcar como pago ao mecânico','settleWage('+i+')'):''}</article>`
 }).join('')
 const total=money(groups.reduce((s,g)=>s+g.value,0))
 return payStyle+head('Pagamento dos mecânicos','Somente mão de obra de ordens pagas. Cada veículo conta uma vez por OS.',add)+filters+
 (wageFilter.from&&wageFilter.to&&wageFilter.from>wageFilter.to?'<p>Confira as datas selecionadas.</p>':'')+
 '<div class="pay-grid">'+(cards||'<div class="panel">Nenhum acerto neste filtro. Use + para acrescentar um mecânico.</div>')+'</div>'+
 '<footer class="pay-summary"><div><b>Pagamentos gerais</b><br>'+groups.reduce((s,g)=>s+g.count,0)+' carro(s) a pagar'+(groups.some(g=>!g.rule&&g.count)?' · Há valores a definir':'')+'</div><strong>'+brl(total)+'</strong></footer>'
}
function wageEditor(index){
 const names=payNames(),name=names[index]
 const available=names
 const options=available.map(n=>[String(names.indexOf(n)),n])
 const rule=name?wageGroup(name).rule:null
 modal(name?'Configurar '+esc(name):'Acrescentar mecânico',`<form class="pay-editor" id="wageForm">
 ${name?'':selectField('Mecânico','person',[...options,['new','Cadastrar novo mecânico']],options.length?'':'new')+'<div id="newPerson">'+field('Nome do mecânico','newName','','text','maxlength="80"')+'</div>'}
 ${name?`${selectField('Cálculo','mode',[['percent','Porcentagem da mão de obra'],['fixed','Valor fixo por acerto'] ],rule?.mode||'percent')}
 <div id="wageRate">${field('Porcentagem (%)','rate',rule?.rate??'','number','min="0.01" max="100" step="0.01"')}</div>
 <div id="wageValue">${field('Valor fixo (R$)','amount',rule?.value??'','number','min="0.01" step="0.01"')}</div>
 <small>O valor fixo é aplicado uma vez ao conjunto de carros a pagar. Salvar não registra um pagamento.</small>`:""}
 <div role="alert" id="wageError"></div>${formActions(name?'Salvar configuração':'Acrescentar mecânico')}</form>`)
 const form=$('#wageForm'),f=form.elements
 function sync(){
  if(!name){$('#newPerson').hidden=f.newName.disabled=f.person.value!=='new';f.newName.required=!f.newName.disabled;return}
  const percent=f.mode.value==='percent'
  $('#wageRate').hidden=f.rate.disabled=!percent;f.rate.required=percent
  $('#wageValue').hidden=f.amount.disabled=percent;f.amount.required=!percent

 }
 form.onchange=sync;sync()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(form.inert||conflict)return
  const newName=!name&&f.person.value==='new'
  const person=name||(newName?f.newName.value.trim():names[f.person.value])
  if(!person||!osNorm(person)||(newName&&names.some(n=>osNorm(n)===osNorm(person)))){$('#wageError').textContent='Selecione um mecânico ou informe um novo nome.';return}
  const rule=!name?{mode:"pending",...(db.payRules||[]).find(r=>osNorm(r.name)===osNorm(person)),name:person,hidden:false}:{name:person,mode:f.mode.value,rate:num(f.rate.value),value:money(num(f.amount.value))}
  if(newName)registerWorkshopMechanic(person)
  db.payRules=[rule,...(db.payRules||[]).filter(r=>osNorm(r.name)!==osNorm(person))]
  form.inert=true;save();await queue
  if(!conflict){wageFilter.person='';closeModal();render()}
 }
}
async function settleWage(index){
 const name=payNames()[index]
 if(!name||conflict)return
 const g=wageGroup(name,wageFilter)
 if(!g.value||!confirm('Confirmar que você já pagou '+brl(g.value)+' a '+name+' por '+g.count+' carro(s)? Isso encerra o acerto e não transfere dinheiro.'))return
 ;(db.wageSettlements??=[]).push({name,date:today(),orders:g.orders,value:g.value})
 save();await queue
 if(!conflict){render();toast('Acerto concluído.')}
}
