const sb = supabase.createClient(CONFIG.url, CONFIG.key);
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rs = n => "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2 });
const pic = p => p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}">` : "🧸";
document.querySelectorAll(".logo").forEach(e => e.textContent = CONFIG.shop);
document.title = CONFIG.shop;
async function run(query) {
  const { data, error } = await query;
  if (error) { alert(error.message); throw error; }
  return data;
}
function showBill(o) {
  const box = $("#print");
  box.hidden = false;
  box.innerHTML = `<div class="invoice"><h2>${esc(CONFIG.shop)}</h2><p>${esc(CONFIG.address || "")} ${esc(CONFIG.phone || "")}</p>
  <div class="meta"><p><b>Bill #${o.id}</b><br>${new Date(o.created_at).toLocaleString("en-IN")}</p>
  <p><b>${esc(o.customer)}</b><br>${esc(o.phone)}<br>${esc(o.address)}</p></div>
  <table><tr><th>Item</th><th>Rate</th><th>Qty</th><th>Amount</th></tr>
  ${o.items.map(i => `<tr><td>${esc(i.name)}</td><td>${rs(i.price)}</td><td>${i.qty}</td><td>${rs(i.price * i.qty)}</td></tr>`).join("")}</table>
  <h3 class="sum"><span>Total</span><span>${rs(o.total)}</span></h3><p>Payment: ${esc(o.payment)} (${esc(o.status)})</p>
  <p>Thank you for shopping with us!</p><div class="pay"></div>
  <div class="acts"><button class="dark" onclick="print()">Print bill</button> <button onclick="$('#print').hidden=true">Close</button></div></div>`;
}
