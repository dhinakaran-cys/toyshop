let toys = [], orders = [];
async function start() {
  const { data } = await sb.auth.getSession();
  const ok = data.session && await run(sb.rpc("is_admin"));
  $("#login").hidden = ok; $("#dash").hidden = !ok; $("#logout").hidden = !data.session;
  if (ok) load(); else if (data.session) alert("This account is not staff.");
}
async function load() {
  toys = await run(sb.from("products").select("*").eq("active", true).order("name"));
  orders = await run(sb.from("orders").select("*").order("id", { ascending: false }).limit(200));
  const today = orders.filter(o => o.status === "Paid" && new Date(o.created_at).toDateString() === new Date().toDateString());
  $("#stats").innerHTML = [["Paid sales from today's orders", rs(today.reduce((a, o) => a + +o.total, 0))], ["Toys listed", toys.length],
    ["Low on stock", toys.filter(t => t.stock <= t.low_at).length], ["Orders to handle", orders.filter(o => !["Paid", "Cancelled"].includes(o.status)).length]]
    .map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join("");
  $("#stock").innerHTML = "<tr><th>Toy</th><th>Price</th><th>Stock</th><th>Sell qty</th><th></th></tr>" + toys.map(t =>
    `<tr class="${t.stock <= t.low_at ? "low" : ""}"><td>${esc(t.name)}</td><td>${rs(t.price)}</td><td>${t.stock}</td>
    <td><input type="number" min="0" max="${t.stock}" data-sell="${t.id}" aria-label="Sell quantity"></td>
    <td><button class="alt" data-edit="${t.id}">Edit</button> <button data-hide="${t.id}">Remove</button></td></tr>`).join("");
  $("#orders").innerHTML = "<tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th></th></tr>" + orders.map(o =>
    `<tr><td>#${o.id} ${esc(o.source)}</td><td>${esc(o.customer)}<br>${esc(o.phone)}</td><td>${rs(o.total)}</td>
    <td>${esc(o.payment)} ${esc(o.upi_ref)}<br>${esc(o.status)}</td><td><button class="alt" data-view="${o.id}">Bill</button>
    ${o.status === "Cancelled" ? "" : `${o.status === "Paid" ? "" : `<button data-pay="${o.id}">Mark paid</button>`} <button data-cancel="${o.id}">Cancel</button>`}</td></tr>`).join("");
}
$("#login").onsubmit = async e => {
  e.preventDefault();
  await run(sb.auth.signInWithPassword(Object.fromEntries(new FormData(e.target))));
  e.target.reset(); start();
};
$("#logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };
$("#item").onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target), file = f.get("photo"), id = f.get("id");
  const row = { name: f.get("name").trim(), category: f.get("category").trim(), price: +f.get("price"),
    stock: +f.get("stock"), low_at: f.get("low_at") === "" ? 5 : +f.get("low_at") };
  if (file.size) {
    const path = crypto.randomUUID() + "." + file.name.split(".").pop().toLowerCase();
    await run(sb.storage.from("toys").upload(path, file));
    row.image_url = sb.storage.from("toys").getPublicUrl(path).data.publicUrl;
  }
  await run(id ? sb.from("products").update(row).eq("id", id) : sb.from("products").insert(row));
  e.target.reset(); e.target.id.value = ""; load();
};
$("#item").onreset = () => $("#item [name=id]").value = "";
$("#dash").onclick = async e => {
  const d = e.target.dataset;
  if (d.edit) {
    const t = toys.find(t => t.id == d.edit), form = $("#item");
    ["id", "name", "category", "price", "stock", "low_at"].forEach(k => form.elements[k].value = t[k]);
    form.scrollIntoView();
  } else if (d.view) showBill(orders.find(o => o.id == d.view));
  else if (d.hide && confirm("Remove this toy from the shop?")) { await run(sb.from("products").update({ active: false }).eq("id", d.hide)); load(); }
  else if (d.pay) { await run(sb.from("orders").update({ status: "Paid" }).eq("id", d.pay)); load(); }
  else if (d.cancel && confirm("Cancel this order and return its stock?")) { await run(sb.rpc("cancel_order", { p_id: +d.cancel })); load(); }
};
$("#bill").onclick = async () => {
  const items = [...document.querySelectorAll("[data-sell]")].filter(i => +i.value > 0).map(i => ({ id: +i.dataset.sell, qty: +i.value }));
  if (!items.length) return alert("Enter a quantity for at least one toy.");
  $("#bill").disabled = true;
  try {
    showBill(await run(sb.rpc("place_order", { p_items: items, p_customer: $("#buyer").value || "Walk-in",
      p_phone: "", p_address: "", p_payment: $("#paid").value, p_counter: true })));
    $("#buyer").value = ""; load();
  } finally { $("#bill").disabled = false; }
};
start();
