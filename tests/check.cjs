const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
let src=['config','app','oficina'].map(n=>fs.readFileSync('dist/'+n+'.js','utf8')).join('\n').replace(/start\(\)\s*$/,'')
vm.runInNewContext(src+`
db.products=[{id:'a',stock:5},{id:'b',stock:0}]
let order={items:[{id:'a',price:12.30,qty:2},{id:'b',price:9.90,qty:1}]}
assert.equal(amount(120,order.items),154.5)
assert.equal(settle(order),false)
assert.equal(db.products[0].stock,5)
db.products[1].stock=1
assert.equal(settle(order),true)
assert.equal(settle(order),false)
assert.equal(db.products[0].stock,3)
assert.equal(db.products[1].stock,0)
`,{assert,document:{addEventListener(){}},window:{addEventListener(){}},localStorage:{getItem(){return null}}})
console.log('Cálculo, saldo insuficiente e baixa única verificados.')
