let toys = [], cart = JSON.parse(localStorage.getItem("cart") || "{}");
if (CONFIG.upi) $("#payment").add(new Option("UPI"));

async function load() {
  toys = await run(sb.from("products").select("*").eq("active", true).order("id", { ascending: false }));
  $("#cat").innerHTML = '<option value="">All categories</option>' +
    [...new Set(toys.map(t => t.category).filter(Boolean))].map(c => `<option>${esc(c)}</option>`).join("");
  draw(); drawCart();
}
function draw() {
  const s = $("#search").value.toLowerCase(), c = $("#cat").value, order = $("#sort").value;
  const list = toys.filter(t => t.name.toLowerCase().includes(s) && (!c || t.category === c));
  if (order !== "new") list.sort((a, b) => order === "low" ? a.price - b.price : b.price - a.price);
  $("#grid").innerHTML = list.map(t => `<article class="card"><div class="pic">${pic(t)}</div><h3>${esc(t.name)}</h3>
    <div>${esc(t.category)}</div><p class="price">${rs(t.price)}</p>
    <button data-add="${t.id}" ${t.stock ? "" : "disabled"}>${t.stock ? "Add to cart" : "Sold out"}</button></article>`).join("") || "No toys found.";
}
function setQty(id, n) {
  const t = toys.find(t => t.id == id);
  n = Math.max(0, Math.min(Math.floor(n) || 0, t.stock, 10));
  if (n) cart[id] = n; else delete cart[id];
  drawCart();
}
function drawCart() {
  let total = 0, count = 0;
  const rows = Object.entries(cart).map(([id, n]) => {
    const t = toys.find(t => t.id == id);
    if (!t || !t.stock) { delete cart[id]; return ""; }
    total += t.price * n; count += n;
    return `<div class="row"><span>${esc(t.name)}<br>${rs(t.price)}</span><input type="number" min="0" max="10" value="${n}" data-qty="${id}" aria-label="Quantity"></div>`;
  });
  localStorage.setItem("cart", JSON.stringify(cart));
  $("#lines").innerHTML = rows.join("") || "Your cart is empty.";
  $("#total").textContent = "Total " + rs(total);
  $("#count").textContent = count;
  $("#checkout").hidden = !count;
}
$("#grid").onclick = e => { const id = e.target.dataset.add; if (id) { setQty(id, (cart[id] || 0) + 1); $("#drawer").hidden = false; } };
$("#lines").onchange = e => setQty(e.target.dataset.qty, e.target.value);
["#search", "#cat", "#sort"].forEach(s => $(s).oninput = draw);
$("#open").onclick = () => $("#drawer").hidden = false;
$("#close").onclick = () => $("#drawer").hidden = true;

$("#checkout").onsubmit = async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target)), button = e.target.querySelector("button");
  button.disabled = true;
  try {
    const o = await run(sb.rpc("place_order", {
      p_items: Object.entries(cart).map(([id, qty]) => ({ id: +id, qty })),
      p_customer: f.customer, p_phone: f.phone, p_address: f.address, p_payment: f.payment, p_counter: false }));
    cart = {}; $("#drawer").hidden = true; e.target.reset();
    showBill(o);
    if (o.payment === "UPI") payBox(o);
    load();
  } finally { button.disabled = false; }
};
function payBox(o) {
  const link = `upi://pay?pa=${encodeURIComponent(CONFIG.upi)}&pn=${encodeURIComponent(CONFIG.shop)}&am=${Number(o.total).toFixed(2)}&cu=INR&tn=Order${o.id}`;
  const box = $("#print .pay");
  box.innerHTML = `<p>Scan to pay, or <a href="${esc(link)}">open your UPI app</a>.</p><div id="qr" style="display:inline-block;background:#fff;padding:10px"></div>
    <input id="ref" placeholder="12-digit UPI reference" maxlength="12"><button id="send">Send reference</button>`;
  new QRCode($("#qr"), { text: link, width: 200, height: 200 });
  $("#send").onclick = async () => {
    const ref = $("#ref").value.trim();
    if (!/^\d{12}$/.test(ref)) return alert("Enter the 12-digit reference number.");
    await run(sb.rpc("add_upi_ref", { p_token: o.token, p_ref: ref }));
    box.textContent = "Reference sent. The shop will confirm your payment.";
  };
}
load();
