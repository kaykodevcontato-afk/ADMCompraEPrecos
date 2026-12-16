const $ = id => document.getElementById(id);
const KEY = 'comprae-central-v1';
const SHOPPING_LIST_KEY = 'comprae-shopping-list-v1';
function readLocalJSON(key,fallback){
 try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):fallback;}
 catch(error){console.warn('Dados locais inválidos:',key,error);return fallback;}
}
let shoppingList = readLocalJSON(SHOPPING_LIST_KEY,[]);
if(!Array.isArray(shoppingList))shoppingList=[];
let db = readLocalJSON(KEY,{stores:[],prices:[],categories:[]});
if(!db || typeof db!=='object' || Array.isArray(db))db={stores:[],prices:[],categories:[]};
if(!Array.isArray(db.stores))db.stores=[];
if(!Array.isArray(db.prices))db.prices=[];
if(!Array.isArray(db.categories))db.categories=[];
db.prices.forEach(p=>{if(p?.category&&!db.categories.some(c=>norm(c)===norm(p.category)))db.categories.push(p.category);});
const money = n => Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
function save(){localStorage.setItem(KEY,JSON.stringify(db));render();}
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2400);}
function storeById(id){return db.stores.find(s=>s.id===id);}
function storeLastPriceCheck(store){
 if(store.lastPriceCheck)return new Date(store.lastPriceCheck);
 const dates=db.prices.filter(p=>p.storeId===store.id&&p.updatedAt).map(p=>new Date(p.updatedAt)).filter(d=>!Number.isNaN(d.getTime()));
 return dates.length?new Date(Math.max(...dates.map(d=>d.getTime()))):null;
}
function storeNextPriceCheck(store){
 const last=storeLastPriceCheck(store);
 if(!last)return new Date();
 const every=Math.max(1,Math.min(365,Number(store.reminderEvery)||1));
 const unit=store.reminderUnit||'week';
 const next=new Date(last);
 if(unit==='day')next.setDate(next.getDate()+every);
 else if(unit==='week')next.setDate(next.getDate()+every*7);
 else next.setMonth(next.getMonth()+every);
 return next;
}
function storeReminderStatus(store){
 const last=storeLastPriceCheck(store),next=storeNextPriceCheck(store),today=new Date();
 today.setHours(0,0,0,0);
 const due=new Date(next);due.setHours(0,0,0,0);
 const diff=Math.ceil((due-today)/86400000);
 if(!last)return {label:'Ainda não conferido',className:'reminder-pending',next};
 if(diff<0)return {label:'Atualização atrasada',className:'reminder-overdue',next};
 if(diff===0)return {label:'Atualizar preços hoje',className:'reminder-today',next};
 if(diff<=2)return {label:`Atualizar em ${diff} dia(s)`,className:'reminder-soon',next};
 return {label:`Próxima conferência: ${next.toLocaleDateString('pt-BR')}`,className:'reminder-ok',next};
}
window.markStorePricesUpdated=id=>{
 const store=storeById(id);if(!store)return;
 store.lastPriceCheck=new Date().toISOString();
 save();
 toast(`Conferência de preços de ${store.name} registrada.`);
};

function productKey(p){return [norm(p.name),norm(p.brand),p.amount,p.unit].join('|');}
function isProduce(p){return norm(p.category)==='frutas e hortifruti';}
function produceMeasure(p){
 const amount=Number(p.amount)||0, unit=norm(p.unit);
 if(amount<=0)return null;
 if(unit==='kg')return {dimension:'massa',baseAmount:amount,baseUnit:'kg',label:'kg'};
 if(unit==='g')return {dimension:'massa',baseAmount:amount/1000,baseUnit:'kg',label:'kg'};
 if(unit==='un'||unit==='unidade'||unit==='unidades')return {dimension:'unidade',baseAmount:amount,baseUnit:'un',label:'unidade'};
 if(unit==='duzia'||unit==='dúzia')return {dimension:'unidade',baseAmount:amount*12,baseUnit:'un',label:'unidade'};
 return null;
}
function comparisonKey(p){
 if(!isProduce(p))return productKey(p);
 const measure=produceMeasure(p);
 return ['hortifruti',norm(p.name),norm(p.brand),measure?.dimension||('unconvertible:'+norm(p.unit))].join('|');
}
function comparableUnitPrice(p){
 const measure=produceMeasure(p);
 return measure?Number(p.price)/measure.baseAmount:null;
}
function formatComparablePrice(p){
 const measure=produceMeasure(p), unitPrice=comparableUnitPrice(p);
 if(!measure||unitPrice===null||!Number.isFinite(unitPrice))return '';
 return `${money(unitPrice)} / ${measure.label}`;
}
function offerSortValue(p){return isProduce(p)?(comparableUnitPrice(p)??Number(p.price)):Number(p.price);}

function render(){
  if($('quickVisitStore'))renderQuickVisit();
  $('statProducts').textContent=new Set(db.prices.map(p=>productKey(p))).size;
  $('statStores').textContent=db.stores.length;
  $('statPrices').textContent=db.prices.length;
  const storeQuery=norm($('storeSearch')?.value||'');const visibleStores=db.stores.filter(s=>!storeQuery||norm([s.name,s.type,s.city,s.location,s.uf,s.address].join(' ')).includes(storeQuery));$('storeList').innerHTML=visibleStores.length?visibleStores.map(s=>{const city=[s.city||s.location,s.uf].filter(Boolean).join('/');const address=s.address||'';const delivery=s.deliveryType==='from'&&Number(s.deliveryFee)>0?`Taxa: ${money(Number(s.deliveryFee))}`:s.deliveryType==='freeAbove'&&Number(s.freeDeliveryMinimum)>0?`Entrega grátis acima de ${money(Number(s.freeDeliveryMinimum))}`:'Entrega grátis em qualquer compra';const reminder=storeReminderStatus(s);const units={day:'dia(s)',week:'semana(s)',month:'mês(es)'};const cadence=`A cada ${Math.max(1,Number(s.reminderEvery)||1)} ${units[s.reminderUnit||'week']}`;return `<div class="store-item"><div class="store-info"><strong>${esc(s.name)}</strong><small>${esc(s.type)}${city?' · '+esc(city):''}${address?' · '+esc(address):''} · ${delivery}</small><small class="reminder-line"><span class="reminder-badge ${reminder.className}">${esc(reminder.label)}</span> · ${cadence}</small><button class="text-btn reminder-action" onclick="markStorePricesUpdated('${s.id}')">✓ Marcar preços conferidos hoje</button></div><div class="store-actions"><button class="text-btn" onclick="editStore('${s.id}')">Editar</button><button class="text-btn" onclick="editStoreReminder('${s.id}')">Lembrete</button><button class="text-btn delete" onclick="deleteStore('${s.id}')">Excluir</button></div></div>`}).join(''):(db.stores.length?'<p class="hint">Nenhuma loja encontrada para essa pesquisa.</p>':'<p class="hint">Nenhum estabelecimento cadastrado.</p>');
  $('priceStore').innerHTML=db.stores.length?'<option value="">Selecione o estabelecimento</option>'+db.stores.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join(''):'<option value="">Cadastre uma loja primeiro</option>';
  const cats=[...new Set([...(db.categories||[]),...db.prices.map(p=>p.category).filter(Boolean)])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  db.categories=cats;
  const selected=$('categoryFilter').value;
  $('categoryFilter').innerHTML='<option value="">Todas as categorias</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('categoryFilter').value=cats.includes(selected)?selected:'';
  const productSelected=$('productCategory').value;
  const customOption='<option value="Personalizado">+ Adicionar categoria personalizada</option>';
  $('productCategory').innerHTML=[...new Set(['Frutas e Hortifruti','Mercado e mercearia','Bebidas','Higiene e limpeza','Farmácia','Pet shop','Roupas','Eletrônicos','Utilidades domésticas','Outros',...cats])].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')+customOption;
  $('productCategory').value=[...$('productCategory').options].some(o=>o.value===productSelected)?productSelected:'Frutas e Hortifruti';
  renderTable();renderComparison();
}

// Seções recolhíveis: controle por classe para funcionar de forma consistente.
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-toggle-panel]');
 if(!button)return;
 const panel=$(button.dataset.togglePanel);
 if(!panel)return;
 const willOpen=panel.classList.contains('is-collapsed');
 panel.classList.toggle('is-collapsed',!willOpen);
 button.setAttribute('aria-expanded',String(willOpen));
 button.textContent=willOpen?'− Ocultar':'＋ Mostrar';
});
function openSection(panelId){
 const panel=$(panelId);
 if(!panel)return;
 panel.classList.remove('is-collapsed');
 const button=document.querySelector(`[data-toggle-panel="${panelId}"]`);
 if(button){button.setAttribute('aria-expanded','true');button.textContent='− Ocultar';}
}
function toggleCustomStoreType(){const custom=$('storeType').value==='Personalizado';$('customStoreTypeWrap').classList.toggle('hidden',!custom);$('customStoreType').required=custom;if(!custom)$('customStoreType').value='';}
$('storeType').addEventListener('change',toggleCustomStoreType);
function toggleDeliveryFee(){const mode=$('deliveryType').value;const from=mode==='from';const freeAbove=mode==='freeAbove';$('deliveryFeeWrap').classList.toggle('hidden',!from);$('deliveryFee').required=from;if(!from)$('deliveryFee').value='';$('freeAboveWrap').classList.toggle('hidden',!freeAbove);$('freeAboveValue').required=freeAbove;if(!freeAbove)$('freeAboveValue').value='';}
$('deliveryType').addEventListener('change',toggleDeliveryFee);
function resetStoreForm(){$('storeForm').reset();$('reminderEvery').value='1';$('reminderUnit').value='week';$('storeId').value='';$('customStoreType').value='';$('customStoreTypeWrap').classList.add('hidden');$('customStoreType').required=false;$('deliveryFeeWrap').classList.add('hidden');$('deliveryFee').required=false;$('deliveryFee').value='';$('freeAboveWrap').classList.add('hidden');$('freeAboveValue').required=false;$('freeAboveValue').value='';$('storeSubmit').textContent='+ Cadastrar estabelecimento';$('storeCancel').classList.add('hidden');}
function toggleCustomCategory(){const custom=$('productCategory').value==='Personalizado';$('customCategoryWrap').classList.toggle('hidden',!custom);$('customCategory').required=custom;if(!custom)$('customCategory').value='';}
$('productCategory').addEventListener('change',toggleCustomCategory);
function resetPriceForm(){$('priceForm').reset();$('priceId').value='';$('productAmount').value='1';$('customCategory').value='';$('customCategoryWrap').classList.add('hidden');$('customCategory').required=false;$('priceSubmit').textContent='+ Registrar preço';$('priceCancel').classList.add('hidden');}
$('storeForm').addEventListener('submit',e=>{e.preventDefault();const id=$('storeId').value;const selectedType=$('storeType').value;const finalType=selectedType==='Personalizado'?$('customStoreType').value.trim():selectedType;if(!finalType){toast('Informe o tipo de comércio.');return;}const deliveryType=$('deliveryType').value;const deliveryFee=deliveryType==='from'?Number($('deliveryFee').value):0;const freeDeliveryMinimum=deliveryType==='freeAbove'?Number($('freeAboveValue').value):0;if(deliveryType==='from'&&!(deliveryFee>0)){toast('Informe um valor válido para a taxa de entrega.');return;}if(deliveryType==='freeAbove'&&!(freeDeliveryMinimum>0)){toast('Informe o valor mínimo para liberar a entrega grátis.');return;}const previous=id?storeById(id):null;const data={id:id||crypto.randomUUID(),name:$('storeName').value.trim(),address:$('storeAddress').value.trim(),city:$('storeCity').value.trim(),uf:$('storeUF').value,type:finalType,deliveryType,deliveryFee,freeDeliveryMinimum,reminderEvery:Math.max(1,Math.min(365,Number($('reminderEvery').value)||1)),reminderUnit:$('reminderUnit').value,lastPriceCheck:previous?.lastPriceCheck||null};if(id){db.stores=db.stores.map(s=>s.id===id?data:s);toast('Estabelecimento atualizado.')}else{db.stores.push(data);toast('Estabelecimento cadastrado.')}resetStoreForm();save();});
$('storeCancel').onclick=resetStoreForm;
window.editStore=id=>{const s=storeById(id);if(!s)return;openSection('storeContent');$('storeId').value=s.id;$('storeName').value=s.name;$('reminderEvery').value=s.reminderEvery||1;$('reminderUnit').value=s.reminderUnit||'week';$('storeAddress').value=s.address||'';$('storeCity').value=s.city||s.location||'';$('storeUF').value=s.uf||'';$('deliveryType').value=s.deliveryType||'free';$('deliveryFee').value=s.deliveryFee>0?s.deliveryFee:'';$('freeAboveValue').value=s.freeDeliveryMinimum>0?s.freeDeliveryMinimum:'';toggleDeliveryFee();const standardTypes=['Mercado','Supermercado','Hortifruti','Farmácia','Pet shop','Loja de roupas','Eletrônicos','Utilidades domésticas','Loja'];if(standardTypes.includes(s.type)){$('storeType').value=s.type;$('customStoreType').value='';$('customStoreTypeWrap').classList.add('hidden');$('customStoreType').required=false;}else{$('storeType').value='Personalizado';$('customStoreType').value=s.type;$('customStoreTypeWrap').classList.remove('hidden');$('customStoreType').required=true;}$('storeSubmit').textContent='Salvar alterações';$('storeCancel').classList.remove('hidden');$('storeName').focus();};
window.editStoreReminder=id=>{
 window.editStore(id);
 openSection('storeContent');
 $('reminderEvery').focus();
 $('reminderEvery').scrollIntoView({behavior:'smooth',block:'center'});
};
window.deleteStore=id=>{const s=storeById(id);if(!s)return;if(!confirm(`Excluir ${s.name} e todos os preços vinculados?`))return;db.stores=db.stores.filter(x=>x.id!==id);db.prices=db.prices.filter(p=>p.storeId!==id);save();toast('Estabelecimento excluído.');};
$('priceForm').addEventListener('submit',e=>{e.preventDefault();if(!db.stores.length){toast('Cadastre um estabelecimento primeiro.');return;}const id=$('priceId').value;const selectedCategory=$('productCategory').value;const finalCategory=selectedCategory==='Personalizado'?$('customCategory').value.trim():selectedCategory;if(!finalCategory){toast('Informe a categoria do produto.');return;}const data={id:id||crypto.randomUUID(),name:$('productName').value.trim(),category:finalCategory,storeId:$('priceStore').value,price:Number($('priceValue').value),amount:Number($('productAmount').value),unit:$('productUnit').value,brand:$('productBrand').value.trim(),barcode:window.quickProductPending?.barcode||'',photo:window.quickProductPending?.photo||'',updatedAt:new Date().toISOString()};if(!data.storeId){toast('Selecione um estabelecimento.');return;}if(!(data.price>0)||!(data.amount>0)){toast('Informe preço e quantidade válidos.');return;}if(!db.categories.some(c=>norm(c)===norm(finalCategory)))db.categories.push(finalCategory);if(id){db.prices=db.prices.map(p=>p.id===id?data:p);toast('Preço atualizado.')}else{db.prices.push(data);toast('Preço registrado.')}window.quickProductPending=null;resetPriceForm();save();});
$('priceCancel').onclick=resetPriceForm;
window.editPrice=id=>{const p=db.prices.find(x=>x.id===id);if(!p)return;window.quickProductPending={barcode:p.barcode||'',photo:p.photo||''};openSection('priceContent');$('priceId').value=p.id;$('productName').value=p.name;const standardCategories=['Frutas e Hortifruti','Mercado e mercearia','Bebidas','Higiene e limpeza','Farmácia','Pet shop','Roupas','Eletrônicos','Utilidades domésticas','Outros'];if(standardCategories.includes(p.category)){$('productCategory').value=p.category;$('customCategory').value='';$('customCategoryWrap').classList.add('hidden');$('customCategory').required=false;}else{$('productCategory').value='Personalizado';$('customCategory').value=p.category;$('customCategoryWrap').classList.remove('hidden');$('customCategory').required=true;}$('priceStore').value=p.storeId;$('priceValue').value=p.price;$('productAmount').value=p.amount;$('productUnit').value=p.unit;$('productBrand').value=p.brand;$('priceSubmit').textContent='Salvar alterações';$('priceCancel').classList.remove('hidden');$('productName').focus();};
window.deletePrice=id=>{if(!confirm('Excluir este preço cadastrado?'))return;db.prices=db.prices.filter(p=>p.id!==id);save();toast('Preço excluído.');};
$('storeSearch').addEventListener('input',render);
function renderTable(){const rows=[...db.prices].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));$('priceTable').innerHTML=rows.length?rows.map(p=>{const s=storeById(p.storeId);return `<tr><td><strong>${esc(p.name)}</strong><br><small>${esc(p.category)}${p.brand?' · '+esc(p.brand):''}</small></td><td>${esc(s?.name||'Estabelecimento removido')}</td><td>${p.amount} ${esc(p.unit)}</td><td class="price-cell">${money(p.price)}</td><td>${new Date(p.updatedAt).toLocaleDateString('pt-BR')}</td><td><div class="actions"><button class="text-btn" onclick="editPrice('${p.id}')">Editar</button><button class="text-btn delete" onclick="deletePrice('${p.id}')">Excluir</button></div></td></tr>`}).join(''):'<tr><td colspan="6" class="table-empty">Nenhum preço cadastrado ainda.</td></tr>';}
let comparisonCategoriesExpanded=false;
const expandedComparisonCategories=new Set();
function renderComparison(){
 const q=norm($('searchInput').value),cat=$('categoryFilter').value;
 let items=db.prices.filter(p=>(!q||norm(p.name+' '+p.brand+' '+p.category).includes(q))&&(!cat||p.category===cat));
 const productGroups=new Map();
 items.forEach(p=>{const k=comparisonKey(p);if(!productGroups.has(k))productGroups.set(k,[]);productGroups.get(k).push(p);});
 if(!productGroups.size){
  $('comparisonResults').innerHTML=`<div class="empty-state"><span>${q?'⌕':'↗'}</span><strong>${q?'Nenhum resultado encontrado':'Pesquise um produto'}</strong><p>${q?'Não há produtos correspondentes aos filtros selecionados.':'Os estabelecimentos com os menores preços aparecerão aqui.'}</p></div>`;
  return;
 }
 const categories=new Map();
 [...productGroups.entries()].forEach(([key,group])=>{
  group.sort((a,b)=>offerSortValue(a)-offerSortValue(b));
  const category=group[0].category||'Sem categoria';
  if(!categories.has(category))categories.set(category,[]);
  categories.get(category).push([key,group]);
 });
 const sortedCategories=[...categories.entries()].sort((a,b)=>a[0].localeCompare(b[0],'pt-BR'));
 const categoryHtml=sortedCategories.map(([category,groups])=>{
  const isOpen=comparisonCategoriesExpanded||expandedComparisonCategories.has(category);
  const productsHtml=groups.map(([key,group])=>{
   const p=group[0],label=`${p.amount} ${p.unit}${p.brand?' · '+p.brand:''}`;
   const hasRange=group.length>1&&group[0].price!==group[group.length-1].price;
   const already=shoppingList.some(x=>x.key===key);
   return `<div class="result-group"><div class="result-title"><div><strong>${esc(p.name)}</strong><small>${esc(label)}</small></div><button class="btn ${already?'ghost':'primary'} add-to-shopping-list" type="button" data-list-key="${esc(key)}">${already?'Na lista ✓':'＋ Adicionar à lista'}</button></div>${group.map((item,i)=>{
    const store=storeById(item.storeId),isCheapest=i===0,isCostliest=hasRange&&i===group.length-1;
    const offerClass=isCheapest?'best':isCostliest?'costliest':'';
    const tag=isCheapest?'<span class="best-tag">MENOR PREÇO</span>':isCostliest?'<span class="highest-tag">MAIOR PREÇO</span>':'<span class="normal-tag">Comparar</span>';
    return `<div class="offer ${offerClass}"><div class="offer-name"><strong>${esc(store?.name||'Estabelecimento')}</strong><small>${esc([store?.city||store?.location,store?.address].filter(Boolean).join(' · ')||store?.type||'')}</small></div><div class="offer-price">${money(item.price)}${isProduce(item)&&formatComparablePrice(item)?`<small class="comparable-price">${esc(formatComparablePrice(item))}</small>`:''}</div>${tag}</div>`;
   }).join('')}</div>`;
  }).join('');
  return `<section class="comparison-category"><button class="category-collapse-toggle" type="button" data-category-toggle="${esc(category)}" aria-expanded="${isOpen}"><span class="category-toggle-icon">${isOpen?'−':'+'}</span><span class="category-heading-text"><strong>${esc(category)}</strong><small>${groups.length} produto(s)</small></span><span class="category-state">${isOpen?'Ocultar':'Mostrar'}</span></button><div class="category-products" ${isOpen?'':'hidden'}>${productsHtml}</div></section>`;
 }).join('');
 $('comparisonResults').innerHTML=`<div class="comparison-category-controls"><strong>${sortedCategories.length} categoria(s)</strong><button class="btn ghost" type="button" id="toggleAllComparisonCategories">${comparisonCategoriesExpanded?'Ocultar todas':'Mostrar todas'}</button></div>${categoryHtml}`;
}
$('comparisonResults').addEventListener('click',event=>{
 const toggle=event.target.closest('[data-category-toggle]');
 if(toggle){
  const category=toggle.dataset.categoryToggle;
  const panel=[...$('comparisonResults').querySelectorAll('.comparison-category')].find(el=>el.querySelector('[data-category-toggle]')?.dataset.categoryToggle===category)?.querySelector('.category-products');
  if(panel){
   const open=panel.hidden;
   if(open)expandedComparisonCategories.add(category);else expandedComparisonCategories.delete(category);
   panel.hidden=!open;
   toggle.setAttribute('aria-expanded',String(open));
   toggle.querySelector('.category-toggle-icon').textContent=open?'−':'+';
   toggle.querySelector('.category-state').textContent=open?'Ocultar':'Mostrar';
  }
  return;
 }
 if(event.target.closest('#toggleAllComparisonCategories')){
  comparisonCategoriesExpanded=!comparisonCategoriesExpanded;
  if(comparisonCategoriesExpanded){
   document.querySelectorAll('#comparisonResults [data-category-toggle]').forEach(button=>expandedComparisonCategories.add(button.dataset.categoryToggle));
  }else{
   expandedComparisonCategories.clear();
  }
  renderComparison();
 }
});
$('searchInput').addEventListener('input',renderComparison);$('categoryFilter').addEventListener('change',renderComparison);$('clearSearch').onclick=()=>{$('searchInput').value='';$('categoryFilter').value='';renderComparison();};

function saveShoppingList(){localStorage.setItem(SHOPPING_LIST_KEY,JSON.stringify(shoppingList));}
function renderShoppingList(){
 const host=$('shoppingListItems'),summary=$('shoppingListSummary');
 if(!shoppingList.length){host.innerHTML='<div class="empty-state compact-empty">Sua lista ainda está vazia. Pesquise um produto e clique em “Adicionar à lista”.</div>';summary.innerHTML='';summary.hidden=true;return;}
 host.innerHTML=shoppingList.map((item,index)=>`<article class="shopping-list-item"><div class="shopping-check"><input type="checkbox" aria-label="Marcar ${esc(item.name)} como comprado"></div><div class="shopping-item-main"><strong>${esc(item.name)}</strong><small>${esc([item.brand,item.amount+' '+item.unit].filter(Boolean).join(' · '))}</small><span>Comprar em: <b>${esc(item.storeName)}</b></span><small>${esc([item.city,item.address].filter(Boolean).join(' · '))}</small></div><div class="shopping-item-price"><strong>${money(item.price)}</strong><small>menor preço encontrado</small>${item.unitPrice!==null&&item.unitPrice!==undefined?`<small>${money(item.unitPrice)} / ${esc(item.measureLabel)}</small>`:''}</div><button class="remove-list-item" type="button" data-remove-list="${index}" aria-label="Remover ${esc(item.name)}">×</button></article>`).join('');
 const total=shoppingList.reduce((sum,item)=>sum+Number(item.price||0),0);
 const comparison=shoppingList.reduce((acc,item)=>{
   const current=db.prices.filter(p=>comparisonKey(p)===item.key);
   const highest=current.length?Math.max(...current.map(p=>Number(p.price)||0)):Number(item.highestPrice||item.price||0);
   acc.highestTotal+=highest;
   acc.savings+=Math.max(0,highest-Number(item.price||0));
   return acc;
 },{highestTotal:0,savings:0});
 summary.hidden=false;
 summary.innerHTML=`<div class="summary-line"><span>${shoppingList.length} produto(s) na lista</span><strong>Total comprando pelos menores preços: ${money(total)}</strong></div><div class="summary-line"><span>Total se comprasse pelos maiores preços cadastrados</span><strong>${money(comparison.highestTotal)}</strong></div><div class="summary-savings"><span>Economia possível escolhendo os menores preços</span><strong>${money(comparison.savings)}</strong></div><small class="summary-note">Economia estimada pela diferença entre o maior e o menor preço cadastrado para cada produto. Não inclui frete ou deslocamento.</small>`;
}
function addToShoppingList(key){
 const selected=db.prices.find(p=>comparisonKey(p)===key);if(!selected)return;const group=db.prices.filter(p=>comparisonKey(p)===key).sort((a,b)=>offerSortValue(a)-offerSortValue(b));
 if(!group.length)return;
 const p=group[0],store=storeById(p.storeId),highest=group[group.length-1],highestStore=storeById(highest.storeId);
 const item={key,name:p.name,brand:p.brand||'',amount:p.amount,unit:p.unit,price:Number(p.price),unitPrice:comparableUnitPrice(p),measureLabel:produceMeasure(p)?.label||'',storeName:store?.name||'Estabelecimento',city:store?.city||store?.location||'',address:store?.address||'',highestPrice:Number(highest.price),highestStoreName:highestStore?.name||'Estabelecimento'};
 const index=shoppingList.findIndex(x=>x.key===key);
 if(index>=0)shoppingList[index]=item;else shoppingList.push(item);
 const currentScrollY=window.scrollY;
 saveShoppingList();renderShoppingList();
 requestAnimationFrame(()=>window.scrollTo({top:currentScrollY,left:0,behavior:'instant'}));
 // Atualiza somente o botão clicado: não recria a consulta, não recolhe categorias
 // e mantém a posição atual da página.
 const addButton=[...document.querySelectorAll('#comparisonResults [data-list-key]')].find(button=>button.dataset.listKey===key);
 if(addButton){addButton.textContent='Na lista ✓';addButton.classList.remove('primary');addButton.classList.add('ghost');}
 toast(index>=0?'Oferta atualizada na sua lista.':'Produto adicionado à lista!');
}
$('comparisonResults').addEventListener('click',event=>{
 const button=event.target.closest('[data-list-key]');
 if(button)addToShoppingList(button.dataset.listKey);
});
$('shoppingListItems').addEventListener('click',event=>{
 const button=event.target.closest('[data-remove-list]');
 if(!button)return;
 const removed=shoppingList[Number(button.dataset.removeList)];
 const currentScrollY=window.scrollY;
 shoppingList.splice(Number(button.dataset.removeList),1);saveShoppingList();renderShoppingList();
 requestAnimationFrame(()=>window.scrollTo({top:currentScrollY,left:0,behavior:'instant'}));
 const addButton=[...document.querySelectorAll('#comparisonResults [data-list-key]')].find(el=>el.dataset.listKey===removed?.key);
 if(addButton){addButton.textContent='＋ Adicionar à lista';addButton.classList.remove('ghost');addButton.classList.add('primary');}
});
$('clearShoppingList').addEventListener('click',()=>{
 if(!shoppingList.length){renderShoppingList();return;}
 if(confirm('Deseja limpar todos os produtos da sua lista?')){
  const currentScrollY=window.scrollY;
  shoppingList=[];saveShoppingList();renderShoppingList();
  requestAnimationFrame(()=>window.scrollTo({top:currentScrollY,left:0,behavior:'instant'}));
  document.querySelectorAll('#comparisonResults [data-list-key]').forEach(button=>{
   button.textContent='＋ Adicionar à lista';button.classList.remove('ghost');button.classList.add('primary');
  });
 }
});
$('printShoppingList').addEventListener('click',()=>{
 if(!shoppingList.length){toast('Adicione produtos à lista antes de imprimir.');return;}
 window.print();
});
renderShoppingList();


// BACKUP: exporta e restaura todos os dados do CompraÊ.
function downloadBackup(){
  try{
    // Sincroniza as categorias usadas nos preços antes de gerar o arquivo.
    db.categories=[...new Set([...(db.categories||[]),...db.prices.map(p=>p.category).filter(Boolean)])];
    const backup={
      app:"CompraÊ Central de Preços",
      version:2,
      createdAt:new Date().toISOString(),
      data:{
        stores:db.stores,
        prices:db.prices,
        categories:db.categories
      },
      shoppingList
    };
    const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    const date=new Date().toISOString().slice(0,10);
    link.href=url;
    link.download=`backup-comprae-${date}.json`;
    link.style.display="none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Não revogar a URL imediatamente: alguns navegadores ainda precisam dela
    // depois do clique para concluir o download.
    setTimeout(()=>URL.revokeObjectURL(url),1500);
    toast("Backup gerado. Verifique a pasta de downloads.");
  }catch(error){
    console.error("Erro ao gerar backup:",error);
    toast("Erro ao gerar o backup. Tente novamente.");
  }
}

function validBackupData(data){
  if(!data || typeof data!=="object" || !Array.isArray(data.stores) || !Array.isArray(data.prices)) return false;
  if(data.categories!==undefined && (!Array.isArray(data.categories) || !data.categories.every(c=>typeof c==="string"))) return false;
  const storeIds=new Set();
  for(const store of data.stores){
    if(!store || typeof store.id!=="string" || typeof store.name!=="string" || typeof store.type!=="string") return false;
    if(storeIds.has(store.id)) return false;
    storeIds.add(store.id);
  }
  for(const price of data.prices){
    if(!price || typeof price.id!=="string" || typeof price.storeId!=="string" || !storeIds.has(price.storeId)) return false;
    if(typeof price.name!=="string" || !Number.isFinite(Number(price.price)) || Number(price.price)<=0) return false;
    if(!Number.isFinite(Number(price.amount)) || Number(price.amount)<=0 || typeof price.unit!=="string") return false;
  }
  return true;
}

$("backupBtn").addEventListener("click",downloadBackup);
$("restoreBtn").addEventListener("click",()=>$("restoreFile").click());
$("restoreFile").addEventListener("change",async event=>{
  const file=event.target.files && event.target.files[0];
  if(!file) return;
  try{
    const parsed=JSON.parse(await file.text());
    // Aceita tanto o formato atual quanto backups antigos que guardavam
    // stores/prices diretamente na raiz do JSON.
    const imported=parsed && parsed.data ? parsed.data : parsed;
    if(!validBackupData(imported)){
      toast("Arquivo inválido ou incompatível.");
      return;
    }
    const restoredCategories=[...(imported.categories||[])];
    imported.prices.forEach(price=>{
      if(price.category && !restoredCategories.some(category=>norm(category)===norm(price.category))){
        restoredCategories.push(price.category);
      }
    });
    const restoredDb={stores:imported.stores,prices:imported.prices,categories:restoredCategories};
    const restoredShoppingList=Array.isArray(parsed.shoppingList)?parsed.shoppingList:shoppingList;
    const countStores=restoredDb.stores.length;
    const countPrices=restoredDb.prices.length;
    if(!confirm(`Restaurar este backup?\n\n${countStores} estabelecimentos e ${countPrices} preços serão carregados.\n\nOs dados atuais deste navegador serão substituídos.`)) return;

    // Grava os dois conjuntos antes de atualizar a interface.
    localStorage.setItem(KEY,JSON.stringify(restoredDb));
    localStorage.setItem(SHOPPING_LIST_KEY,JSON.stringify(restoredShoppingList));
    db=restoredDb;
    shoppingList=restoredShoppingList;
    resetStoreForm();
    resetPriceForm();
    render();
    renderShoppingList();
    toast("Backup restaurado com sucesso!");
  }catch(error){
    console.error("Erro ao restaurar backup:",error);
    toast("Não foi possível restaurar. Verifique o arquivo e o espaço disponível.");
  }finally{
    event.target.value="";
  }
});

// INÍCIO DO MÓDULO DE CADASTRO RÁPIDO
let quickStream=null, quickDetector=null, quickScanActive=false, quickPhotoData="";
const quickVideo=$("barcodeVideo"), quickStatus=$("scannerStatus");

function renderQuickVisit(){
 const select=$("quickVisitStore");
 if(!select)return;
 const selected=select.value;
 select.innerHTML='<option value="">Selecione a loja onde você está</option>'+db.stores.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}${s.city?' · '+esc(s.city):''}</option>`).join('');
 if(db.stores.some(s=>s.id===selected))select.value=selected;
 renderQuickVisitResults();
}
function renderQuickVisitResults(){
 const storeId=$("quickVisitStore")?.value||"";
 const query=norm($("quickVisitSearch")?.value||"");
 const target=$("quickVisitResults");
 if(!target)return;
 if(!storeId){target.innerHTML='<p class="hint">Selecione uma loja para ver os produtos cadastrados nela.</p>';return;}
 const products=db.prices.filter(p=>p.storeId===storeId);
 const filtered=products.filter(p=>!query||norm([p.name,p.brand,p.barcode].join(" ")).includes(query));
 if(!filtered.length){target.innerHTML=products.length?'<p class="hint">Nenhum produto corresponde à pesquisa nesta loja.</p>':'<p class="hint">Ainda não há produtos cadastrados nesta loja. Use a leitura abaixo para adicionar o primeiro.</p>';return;}
 target.innerHTML='<strong class="visit-results-title">Produtos desta loja</strong>'+filtered.sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(p=>`<button type="button" class="visit-product" onclick="selectVisitProduct('${p.id}')"><span><strong>${esc(p.name)}</strong><small>${esc(p.brand||p.category)} · ${p.amount} ${esc(p.unit)} · Atualizado ${new Date(p.updatedAt).toLocaleDateString("pt-BR")}</small></span><b>${money(p.price)}</b><span class="visit-select-label">Atualizar</span></button>`).join('');
}
window.selectVisitProduct=id=>{
 const product=db.prices.find(p=>p.id===id);
 if(!product)return;
 openSection("priceContent");
 editPrice(id);
 $("priceStore").value=product.storeId;
 $("priceForm").scrollIntoView({behavior:"smooth",block:"center"});
 $("priceValue").focus();
 toast("Produto selecionado. Confira o preço novo e salve.");
};

async function lookupQuickBarcode(){
  const code=$("quickBarcode").value.trim();
  if(!code){$("lookupStatus").textContent="Informe ou leia um código de barras primeiro.";return;}
  $("lookupStatus").textContent="Consultando catálogo de produtos...";
  try{
    const response=await fetch("https://world.openfoodfacts.org/api/v2/product/"+encodeURIComponent(code)+".json?fields=product_name,product_name_pt,brands,image_front_url,image_url,quantity,categories");
    if(!response.ok)throw new Error("Falha na consulta");
    const result=await response.json();
    if(result.status!==1||!result.product){
      $("lookupStatus").textContent="Produto não encontrado no catálogo. Digite o nome e a marca manualmente.";
      return;
    }
    const p=result.product;
    const name=p.product_name_pt||p.product_name||"";
    if(name)$("quickName").value=name;
    if(p.brands)$("quickBrand").value=p.brands.split(",")[0].trim();
    const imageUrl=p.image_front_url||p.image_url||"";
    if(imageUrl){
      try{
        const imageResponse=await fetch(imageUrl);
        if(imageResponse.ok){
          const blob=await imageResponse.blob();
          const file=new File([blob],"produto-catalogo.jpg",{type:blob.type||"image/jpeg"});
          const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
          const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=data;});
          const scale=Math.min(1,700/Math.max(img.width,img.height)),canvas=document.createElement("canvas");
          canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
          canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
          quickPhotoData=canvas.toDataURL("image/jpeg",0.72);
          $("quickPhotoPreview").src=quickPhotoData;$("quickPhotoPreview").classList.remove("hidden");
        }
      }catch(imageError){}
    }
    $("lookupStatus").textContent="Produto localizado! Confira e edite o nome, a marca ou a foto se necessário.";
    toast("Produto encontrado pelo código de barras.");
  }catch(error){
    $("lookupStatus").textContent="Não foi possível consultar o catálogo agora. Confira sua internet ou preencha manualmente.";
  }
}

// Importação por copiar e colar: aceita texto Campo: valor ou JSON simples.
function parsePastedProductStore(raw){
  const aliases = {
    name:["produto","nome","nome do produto","descrição","descricao","item"],
    brand:["marca","fabricante"],
    barcode:["codigo de barras","código de barras","ean","gtin","codigo","código"],
    price:["preco","preço","valor","valor unitario","valor unitário"],
    amount:["quantidade","qtd","peso","volume"],
    unit:["unidade","un","medida"],
    category:["categoria","departamento","seção","secao"],
    store:["loja","estabelecimento","mercado","supermercado"],
    address:["endereco","endereço","logradouro"],
    city:["cidade","municipio","município"],
    uf:["uf","estado"],
    storeType:["tipo de comercio","tipo de comércio","tipo da loja","tipo"],
    deliveryFee:["taxa de entrega","frete"]
  };
  const cleanKey = value => norm(value).replace(/[:：]+$/,"");
  const data = {};
  try{
    const parsed = JSON.parse(raw);
    if(parsed && typeof parsed === "object" && !Array.isArray(parsed)){
      Object.entries(parsed).forEach(([key,value])=>{if(value!==null&&value!==undefined)data[cleanKey(key)]=String(value);});
    }
  }catch(e){
    raw.split(/\r?\n/).forEach(line=>{
      const match=line.match(/^\s*([^:：=]{2,45})\s*[:：=]\s*(.*?)\s*$/);
      if(match)data[cleanKey(match[1])]=match[2];
    });
  }
  const result={};
  for(const [field,names] of Object.entries(aliases)){
    const found=Object.entries(data).find(([key])=>names.some(name=>cleanKey(name)===key));
    if(found)result[field]=found[1].trim();
  }
  return result;
}
function selectOptionByText(select, value){
  if(!value)return false;
  const wanted=norm(value);
  const option=[...select.options].find(o=>norm(o.value)===wanted||norm(o.textContent)===wanted||norm(o.textContent).startsWith(wanted+" "));
  if(option){select.value=option.value;select.dispatchEvent(new Event("change"));return true;}
  return false;
}
$("applyQuickPaste").addEventListener("click",()=>{
  const raw=$("quickPasteData").value.trim();
  if(!raw){toast("Cole as informações do produto e da loja primeiro.");return;}
  const d=parsePastedProductStore(raw);
  let filled=0;
  const set=(id,value)=>{if(value!==undefined&&value!==""){$(id).value=value;filled++;}};
  set("quickName",d.name);set("quickBrand",d.brand);set("quickBarcode",d.barcode);
  if(d.name)set("productName",d.name);
  if(d.brand)set("productBrand",d.brand);
  if(d.barcode)set("quickBarcode",d.barcode.replace(/\D/g,""));
  if(d.price)set("priceValue",d.price.replace(/[R$\s]/g,"").replace(",","."));
  if(d.amount){
    const amountMatch=d.amount.match(/[\d.,]+/);
    if(amountMatch)set("productAmount",amountMatch[0].replace(",","."));
    const unitMatch=d.amount.match(/[a-zA-ZÀ-ÿ]+/);
    if(unitMatch&&!d.unit)d.unit=unitMatch[0];
  }
  if(d.unit)selectOptionByText($("productUnit"),d.unit);
  if(d.category){
    const matched=selectOptionByText($("productCategory"),d.category);
    if(!matched){$("productCategory").value="Personalizado";$("productCategory").dispatchEvent(new Event("change"));set("customCategory",d.category);}
  }
  // Dados da loja são preenchidos no formulário próprio; o usuário confirma o cadastro.
  if(d.store)set("storeName",d.store);
  if(d.address)set("storeAddress",d.address);
  if(d.city)set("storeCity",d.city);
  if(d.uf){
    const uf=d.uf.trim().toUpperCase();
    if([...$("storeUF").options].some(o=>o.value===uf))set("storeUF",uf);
    else if([...$("storeUF").options].some(o=>norm(o.textContent)===norm(d.uf)))selectOptionByText($("storeUF"),d.uf);
  }
  if(d.storeType){
    if(!selectOptionByText($("storeType"),d.storeType)){
      $("storeType").value="Personalizado";$("storeType").dispatchEvent(new Event("change"));set("customStoreType",d.storeType);
    }
  }
  if(d.deliveryFee){$("deliveryType").value="from";$("deliveryType").dispatchEvent(new Event("change"));set("deliveryFee",d.deliveryFee.replace(/[R$\s]/g,"").replace(",",".") );}
  if(d.store){
    const existing=db.stores.find(store=>norm(store.name)===norm(d.store));
    if(existing){$("priceStore").value=existing.id;}
  }
  $("pasteImportStatus").textContent=filled
    ? `${filled} campo(s) preenchido(s). Confira os dados. Salve a loja no formulário “Cadastro das lojas” e depois selecione-a para registrar o preço.`
    : "Não reconheci os campos. Use linhas no formato “Produto: Arroz”, “Loja: Mercado” e “Preço: 5,99”.";
  if(filled)toast("Informações copiadas para os cadastros. Revise antes de salvar.");
});
$("clearQuickPaste").addEventListener("click",()=>{
  $("quickPasteData").value="";
  $("pasteImportStatus").textContent="Você pode colar os dados em linhas no formato “Campo: informação”.";
});

$("lookupBarcode").addEventListener("click",lookupQuickBarcode);
$("quickBarcode").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();lookupQuickBarcode();}});
$("quickBarcode").addEventListener("change",lookupQuickBarcode);
$("takeProductPhoto").addEventListener("click",()=>$("quickPhoto").click());
$("openQuickProduct").addEventListener("click",()=>{$("quickProductPanel").classList.remove("hidden");renderQuickVisit();$("quickVisitStore").focus();});
$("quickVisitStore").addEventListener("change",renderQuickVisitResults);
$("quickVisitSearch").addEventListener("input",renderQuickVisitResults);
$("closeQuickProduct").addEventListener("click",()=>{stopQuickScanner("Leitura encerrada.");$("quickProductPanel").classList.add("hidden");});
function stopQuickScanner(message){
  quickScanActive=false;
  if(quickStream){quickStream.getTracks().forEach(t=>t.stop());quickStream=null;}
  if(quickVideo){quickVideo.pause();quickVideo.srcObject=null;quickVideo.classList.add("hidden");}
  $("startScanner").disabled=false;$("stopScanner").disabled=true;
  if(message)quickStatus.textContent=message;
}
async function quickScanLoop(){
  if(!quickScanActive||!quickDetector||!quickVideo)return;
  try{if(quickVideo.readyState>=2){const found=await quickDetector.detect(quickVideo);if(found.length&&found[0].rawValue){$("quickBarcode").value=found[0].rawValue;stopQuickScanner("Código lido: "+found[0].rawValue);toast("Código de barras identificado!");lookupQuickBarcode();return;}}}catch(e){}
  if(quickScanActive)requestAnimationFrame(quickScanLoop);
}
$("startScanner").addEventListener("click",async()=>{
  if(!navigator.mediaDevices?.getUserMedia){quickStatus.textContent="A câmera exige HTTPS ou localhost. Digite o código ou use um leitor externo.";return;}
  if(!("BarcodeDetector" in window)){quickStatus.textContent="Este navegador não oferece leitor nativo compatível. Digite o código ou use leitor USB/Bluetooth.";return;}
  try{
    const supported=await BarcodeDetector.getSupportedFormats();
    const formats=["ean_13","ean_8","upc_a","upc_e","code_128","itf","codabar"].filter(f=>supported.includes(f));
    if(!formats.length)throw new Error("Sem formatos compatíveis");
    quickDetector=new BarcodeDetector({formats});
    quickStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    quickVideo.srcObject=quickStream;quickVideo.classList.remove("hidden");await quickVideo.play();
    quickScanActive=true;$("startScanner").disabled=true;$("stopScanner").disabled=false;
    quickStatus.textContent="Aponte a câmera para o código de barras.";quickScanLoop();
  }catch(e){stopQuickScanner("Não foi possível abrir a câmera. Verifique as permissões do navegador.");}
});
$("stopScanner").addEventListener("click",()=>stopQuickScanner("Leitura pausada."));
$("quickBarcode").addEventListener("input",e=>e.target.value=e.target.value.replace(/[^0-9]/g,""));
$("quickPhoto").addEventListener("change",async e=>{
  const f=e.target.files?.[0];if(!f){quickPhotoData="";$("quickPhotoPreview").classList.add("hidden");return;}
  if(!f.type.startsWith("image/")){toast("Selecione uma imagem.");e.target.value="";return;}
  try{
    const raw=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f);});
    const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=raw;});
    const scale=Math.min(1,700/Math.max(img.width,img.height)),canvas=document.createElement("canvas");
    canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    quickPhotoData=canvas.toDataURL("image/jpeg",0.72);
    $("quickPhotoPreview").src=quickPhotoData;$("quickPhotoPreview").classList.remove("hidden");
  }catch(err){toast("Não foi possível carregar a foto.");}
});
$("useQuickProduct").addEventListener("click",()=>{
  const name=$("quickName").value.trim();
  const storeId=$("quickVisitStore").value;
  if(!storeId){toast("Selecione primeiro o estabelecimento onde você está.");$("quickVisitStore").focus();return;}
  if(!name){toast("Informe o nome do produto.");$("quickName").focus();return;}
  window.quickProductPending={barcode:$("quickBarcode").value.trim(),photo:quickPhotoData};
  $("priceId").value="";
  $("priceStore").value=storeId;
  $("productName").value=name;$("productBrand").value=$("quickBrand").value.trim();
  $("priceSubmit").textContent="+ Registrar preço";
  $("priceCancel").classList.add("hidden");
  stopQuickScanner("Código capturado. Complete o preço abaixo.");
  $("quickProductPanel").classList.add("hidden");
  $("priceForm").scrollIntoView({behavior:"smooth",block:"center"});
  $("priceValue").focus();
  toast("Dados transferidos. Complete loja, categoria, preço e quantidade.");
});
window.addEventListener("beforeunload",()=>stopQuickScanner());
