const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
let src=['config','app','oficina'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n').replace(/start\(\)\s*$/,'')
;(async()=>{const QR=(await import(process.cwd()+"/dist/qr.js")).default
vm.runInNewContext(src+`
printProfile={pix:'test@example.com',city:'SAO PEDRO DA ALDEIA',responsible:'Oficina',address:'Rua Exemplo'}
db.logo='data:image/png;base64,AA'
const o={id:'o',client:{name:'A&B'},total:347.01,no:1234,date:'2026-12-22',cars:[{id:'a',model:'Palio',message:'SECRET',internal:'PRIVATE'}],items:[{kind:'external',name:'Filtro',side:'Esquerdo',position:'Dianteiro',price:147,qty:1,vehicle:'a',supplier:'SUPPLIER'},{kind:'service',name:'Mão de obra',price:200.01,qty:1,vehicle:'a'}]}
db.transactions=[{orderId:'o',value:100,method:'Pix'}]
const text=pixText(printProfile.pix,db.name,printProfile.city,due(o),o.no)
assert(text.includes('5406247.01'))
const svg=pixSVG(QR,text)
const html=a4Note(o,'Ordem de serviço',svg)
assert(html.includes('Filtro · Esquerdo · Dianteiro'));assert(!selectField('Lado','side',[],'','',false).includes('required'));assert(selectField('Tipo','kind',[]).includes('required'));assert.equal(laborTotal(o),200.01)
assert(html.includes('A&amp;B')&&html.includes('<img')&&html.includes('Mão de obra')&&!/SECRET|PRIVATE|SUPPLIER/.test(html))
assert(html.indexOf('<svg')>html.indexOf('Assinatura do responsável'))
assert(svg.includes('<path'))
assert.equal(itemDescriptionForPrint({name:'Filtro'}),'Filtro')
db.transactions[0].value=347.01
assert.equal(due(o),0)
console.log('OK')
`,{QR,fs,assert,console,document:{addEventListener(){}},window:{addEventListener(){}},localStorage:{getItem(){return null}}})
})()
