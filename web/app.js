(function () {
  "use strict";

  var STORAGE_KEY = "ohmycafe_3nf_v1";
  var TABLES = ["cashiers", "customers", "items", "transactions", "transaction_details"];
  var PAYMENTS = ["Cash", "Debit Card", "Credit Card", "E-Wallet"];
  var TIERS = ["Gold", "Silver", "Regular"];
  var SHIFTS = ["Morning", "Afternoon", "Evening", "Night"];
  var PAGE_META = {
    dashboard: { title: "Overview", sub: "Daily sales, recent tickets, and menu performance" },
    transactions: { title: "Orders", sub: "Search, filter, and manage counter orders" },
    items: { title: "Menu", sub: "Products, categories, and pricing" },
    customers: { title: "Customers", sub: "Registered guests and order history" },
    cashiers: { title: "Cashiers", sub: "Staff members and handled orders" },
    analytics: { title: "Analytics", sub: "Sales breakdown across items, shifts, and payments" }
  };
  var ID_RULES = {
    cashier: { prefix: "EMP-", pad: 2, re: /^EMP-\d{2,}$/, label: "EMP-07" },
    customer: { prefix: "CUST-", pad: 3, re: /^CUST-\d{3,}$/, label: "CUST-050" },
    item: { prefix: "ITM-", pad: 2, re: /^ITM-\d{2,}$/, label: "ITM-20" }
  };
  var CATEGORY_COLORS = {
    "Bakery & Pastry": "amber",
    "Beverage": "green",
    "Breakfast & Meal": "olive",
    "Cake & Dessert": "rose",
    "Pantry & Spread": "slate",
    "Merchandise & Others": "accent",
    "Snack & Confectionery": "slate"
  };
  var PAYMENT_COLORS = { "Cash": "green", "Debit Card": "slate", "Credit Card": "rose", "E-Wallet": "amber" };
  var TIER_COLORS = { "Gold": "amber", "Silver": "slate", "Regular": "olive" };
  var SHIFT_COLORS = { "Morning": "amber", "Afternoon": "accent", "Evening": "rose", "Night": "slate" };

  var ARCHIVE = {
    period: "30 Oct 2016 – 09 Apr 2017",
    orders: 9465,
    revenue: 572892000,
    lineItems: 18887,
    units: 20507,
    multiItem: 5517,
    items: [
      ["Coffee", 5471, 153188000], ["Bread", 3325, 83125000], ["Tea", 1435, 31570000],
      ["Cake", 1025, 35875000], ["Pastry", 856, 22256000], ["Sandwich", 771, 32382000],
      ["Medialuna", 616, 13552000], ["Hot chocolate", 590, 18880000], ["Cookies", 540, 9720000],
      ["Brownie", 379, 10612000]
    ],
    categories: [
      ["Beverage", 8305, 222103000], ["Bakery & Pastry", 6740, 167926000],
      ["Breakfast & Meal", 2022, 88031000], ["Cake & Dessert", 3083, 81888000],
      ["Merchandise & Others", 102, 7120000], ["Pantry & Spread", 236, 5510000],
      ["Snack & Confectionery", 19, 314000]
    ],
    shifts: { Morning: 4103, Afternoon: 5089, Evening: 261, Night: 12 },
    dayTypes: { Weekday: 6145, Weekend: 3320 },
    payments: { "Cash": 3984, "Debit Card": 2485, "Credit Card": 981, "E-Wallet": 2015 },
    tiers: { Gold: 3037, Silver: 3154, Regular: 3274 },
    cashiers: [
      ["EMP-04 · Melati Anggraini", 2559, 167405000],
      ["EMP-03 · Rendra Prakoso", 2530, 163851000],
      ["EMP-01 · Darmawan Setiadi", 2101, 113070000],
      ["EMP-02 · Sinta Maharani", 2002, 111776000],
      ["EMP-06 · Kirana Puspita", 141, 9137000],
      ["EMP-05 · Farhan Alamsyah", 132, 7653000]
    ]
  };

  var REMOVE_ICON = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>';

  var state = loadState();
  var currentPage = "dashboard";
  var analyticsScope = "live";
  var formCtx = null;
  var noticeTimer = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function validShape(d) {
    return d && TABLES.every(function (t) { return Array.isArray(d[t]); });
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (validShape(parsed)) return parsed;
      }
    } catch (e) { /* fallback to seed */ }
    return clone(window.SEED_DATA);
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { showNotice("Could not save changes: " + e.message, "error"); }
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function idr(n) { return "Rp " + Math.round(n).toLocaleString("id-ID"); }
  function int(n) { return Math.round(n).toLocaleString("id-ID"); }
  function pct(n) { return (n * 100).toFixed(1) + "%"; }
  function $(id) { return document.getElementById(id); }

  function tag(text, color) {
    var dot = color ? '<span class="tag-dot ' + color + '"></span>' : "";
    return '<span class="tag">' + dot + esc(text) + "</span>";
  }

  function parseDT(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s || "");
    if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5] };
  }
  function shiftOf(s) {
    var p = parseDT(s); if (!p) return "Morning";
    if (p.h < 12) return "Morning";
    if (p.h < 17) return "Afternoon";
    if (p.h < 21) return "Evening";
    return "Night";
  }
  function dayTypeOf(s) {
    var p = parseDT(s); if (!p) return "Weekday";
    var dow = new Date(p.y, p.mo - 1, p.d).getDay();
    return dow === 0 || dow === 6 ? "Weekend" : "Weekday";
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDT(s) {
    var p = parseDT(s); if (!p) return s || "";
    return (p.d < 10 ? "0" : "") + p.d + " " + MONTHS[p.mo - 1] + " " + p.y + ", " +
      (p.h < 10 ? "0" : "") + p.h + ":" + (p.mi < 10 ? "0" : "") + p.mi;
  }
  function toInputDT(s) {
    var p = parseDT(s); if (!p) return "";
    return s.slice(0, 10) + "T" + s.slice(11, 16);
  }
  function nowDT() {
    var d = new Date();
    function z(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes());
  }

  function item(id) { return state.items.find(function (x) { return x.item_id === id; }); }
  function customer(id) { return state.customers.find(function (x) { return x.customer_id === id; }); }
  function cashier(id) { return state.cashiers.find(function (x) { return x.cashier_id === id; }); }
  function tx(id) { return state.transactions.find(function (x) { return x.transaction_id === id; }); }

  function linesOf(txId) {
    return state.transaction_details.filter(function (d) { return d.transaction_id === txId; }).map(function (d) {
      var it = item(d.item_id) || { item_name: d.item_id, category: "", unit_price_idr: 0 };
      return {
        item_id: d.item_id,
        name: it.item_name,
        category: it.category,
        price: it.unit_price_idr,
        qty: d.quantity,
        subtotal: it.unit_price_idr * d.quantity
      };
    });
  }
  function totalOf(txId) {
    return linesOf(txId).reduce(function (s, l) { return s + l.subtotal; }, 0);
  }
  function basketText(txId) {
    var ls = linesOf(txId);
    var txt = ls.slice(0, 3).map(function (l) { return l.name + " ×" + l.qty; }).join(", ");
    if (ls.length > 3) txt += " +" + (ls.length - 3) + " more";
    return txt;
  }

  function nextId(type) {
    var rule = ID_RULES[type];
    var key = type + "_id";
    var list = state[type === "cashier" ? "cashiers" : type === "customer" ? "customers" : "items"];
    var max = 0;
    list.forEach(function (r) {
      var n = parseInt(String(r[key]).replace(/\D/g, ""), 10);
      if (n > max) max = n;
    });
    var s = String(max + 1);
    while (s.length < rule.pad) s = "0" + s;
    return rule.prefix + s;
  }
  function nextTxId() {
    return state.transactions.reduce(function (m, t) { return Math.max(m, t.transaction_id); }, 0) + 1;
  }

  function showNotice(msg, type) {
    var n = $("notice");
    n.className = "notice " + (type || "info");
    n.textContent = msg;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { n.classList.add("hidden"); }, type === "error" ? 7000 : 4000);
  }

  // ---------- Aggregates ----------
  function liveStats() {
    var txs = state.transactions;
    var revenue = 0, units = 0, lineItems = 0, multi = 0;
    var itemAgg = {}, catAgg = {}, shifts = {}, days = {}, pays = {}, tiers = {}, cashAgg = {};
    SHIFTS.forEach(function (s) { shifts[s] = 0; });
    state.cashiers.forEach(function (c) {
      cashAgg[c.cashier_id] = { label: c.cashier_id + " · " + c.cashier_name, orders: 0, rev: 0 };
    });
    txs.forEach(function (t) {
      var ls = linesOf(t.transaction_id);
      var total = ls.reduce(function (s, l) { return s + l.subtotal; }, 0);
      revenue += total;
      lineItems += ls.length;
      if (ls.length > 1) multi++;
      ls.forEach(function (l) {
        units += l.qty;
        var a = itemAgg[l.name] || (itemAgg[l.name] = [l.name, 0, 0]);
        a[1] += l.qty;
        a[2] += l.subtotal;
        var c = catAgg[l.category] || (catAgg[l.category] = [l.category, 0, 0]);
        c[1] += l.qty;
        c[2] += l.subtotal;
      });
      shifts[shiftOf(t.date_time)]++;
      var dt = dayTypeOf(t.date_time);
      days[dt] = (days[dt] || 0) + 1;
      pays[t.payment_method] = (pays[t.payment_method] || 0) + 1;
      var cu = customer(t.customer_id);
      if (cu) tiers[cu.membership_tier] = (tiers[cu.membership_tier] || 0) + 1;
      var ca = cashAgg[t.cashier_id];
      if (ca) { ca.orders++; ca.rev += total; }
    });
    function sortedByUnits(o) {
      return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b[1] - a[1] || b[2] - a[2]; });
    }
    return {
      orders: txs.length,
      revenue: revenue,
      units: units,
      lineItems: lineItems,
      multi: multi,
      items: sortedByUnits(itemAgg),
      categories: Object.keys(catAgg).map(function (k) { return catAgg[k]; }).sort(function (a, b) { return b[2] - a[2]; }),
      shifts: shifts,
      dayTypes: days,
      payments: pays,
      tiers: tiers,
      cashiers: Object.keys(cashAgg).map(function (k) { return [cashAgg[k].label, cashAgg[k].orders, cashAgg[k].rev]; }).sort(function (a, b) { return b[2] - a[2]; })
    };
  }

  function archiveStats() {
    return {
      orders: ARCHIVE.orders,
      revenue: ARCHIVE.revenue,
      units: ARCHIVE.units,
      lineItems: ARCHIVE.lineItems,
      multi: ARCHIVE.multiItem,
      items: ARCHIVE.items,
      categories: ARCHIVE.categories,
      shifts: ARCHIVE.shifts,
      dayTypes: ARCHIVE.dayTypes,
      payments: ARCHIVE.payments,
      tiers: ARCHIVE.tiers,
      cashiers: ARCHIVE.cashiers
    };
  }

  // ---------- Rendering ----------
  // Scale against `total` (100% full track = 100% of total), so every track has
  // identical pixel width and the filled bar strictly matches the true share.
  function bar(label, value, total, text, color) {
    var ratio = total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
    var w = value > 0 ? Math.max(1.5, +(ratio * 100).toFixed(1)) : 0;
    return '<div class="bar-row">' +
      '<div class="bar-meta">' +
        '<span class="bar-label" title="' + esc(label) + '">' + esc(label) + '</span>' +
        '<span class="bar-value">' + esc(text) + '</span>' +
      '</div>' +
      '<span class="bar-track"><span class="bar-fill ' + (color || "") + '" style="width:' + w + '%"></span></span>' +
      '</div>';
  }

  function kpi(label, value, sub) {
    return "<div class='kpi'><div class='kpi-label'>" + esc(label) + "</div><div class='kpi-value'>" + esc(value) + "</div><div class='kpi-sub'>" + esc(sub) + "</div></div>";
  }

  function renderDashboard() {
    var s = liveStats();
    var aov = s.orders ? s.revenue / s.orders : 0;
    $("dash-kpis").innerHTML =
      kpi("Gross revenue", idr(s.revenue), int(s.orders) + " completed orders") +
      kpi("Items sold", int(s.units), "Across " + state.items.length + " menu items") +
      kpi("Average order", idr(aov), (s.orders ? pct(s.multi / s.orders) : "0.0%") + " with 2+ items") +
      kpi("Customers", int(state.customers.length), state.cashiers.length + " active cashiers");

    var recent = state.transactions.slice().sort(function (a, b) {
      return a.date_time < b.date_time ? 1 : a.date_time > b.date_time ? -1 : b.transaction_id - a.transaction_id;
    }).slice(0, 6);

    $("dash-recent").innerHTML =
      "<thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Payment</th><th class='num'>Total</th><th></th></tr></thead><tbody>" +
      (recent.length ? recent.map(function (t) {
        var cu = customer(t.customer_id);
        return "<tr>" +
          "<td class='cell-strong'>#" + t.transaction_id + "<span class='cell-sub'>" + esc(fmtDT(t.date_time)) + "</span></td>" +
          "<td>" + esc(cu ? cu.customer_name : t.customer_id) + "</td>" +
          "<td class='wrap'>" + esc(basketText(t.transaction_id)) + "</td>" +
          "<td>" + tag(t.payment_method, PAYMENT_COLORS[t.payment_method]) + "</td>" +
          "<td class='num cell-strong'>" + idr(totalOf(t.transaction_id)) + "</td>" +
          "<td><div class='row-actions'><button class='act' data-act='receipt' data-type='transaction' data-id='" + t.transaction_id + "' type='button'>Receipt</button></div></td>" +
          "</tr>";
      }).join("") : "<tr><td colspan='6' class='empty'>No orders recorded yet.</td></tr>") + "</tbody>";

    var top = s.items.slice(0, 6);
    var totalUnits = s.units || 1;
    $("dash-top-items").innerHTML = top.length ? top.map(function (r) {
      return bar(r[0], r[1], totalUnits, int(r[1]) + " sold (" + pct(r[1] / totalUnits) + ")", "accent");
    }).join("") : "<p class='cell-sub'>No sales yet.</p>";

    var totalRev = s.revenue || 1;
    $("dash-categories").innerHTML = s.categories.length ? s.categories.map(function (c) {
      var col = CATEGORY_COLORS[c[0]] || "accent";
      return "<div class='cat-tile'>" +
        "<div class='cat-name'><span class='tag-dot " + col + "'></span>" + esc(c[0]) + "</div>" +
        "<div class='cat-rev'>" + idr(c[2]) + "</div>" +
        "<div class='cat-meta'>" + int(c[1]) + " sold · " + pct(c[2] / totalRev) + "</div>" +
        "</div>";
    }).join("") : "<p class='cell-sub'>No sales yet.</p>";
  }

  function fillSelect(id, options, allLabel) {
    var sel = $(id), cur = sel.value;
    sel.innerHTML = "<option value=''>" + esc(allLabel) + "</option>" + options.map(function (o) {
      return "<option value='" + esc(o.value) + "'>" + esc(o.label) + "</option>";
    }).join("");
    if (options.some(function (o) { return o.value === cur; })) sel.value = cur;
  }

  function renderTransactions() {
    var pays = PAYMENTS.slice();
    state.transactions.forEach(function (t) { if (pays.indexOf(t.payment_method) < 0) pays.push(t.payment_method); });
    fillSelect("tx-payment-filter", pays.map(function (p) { return { value: p, label: p }; }), "All payments");
    fillSelect("tx-cashier-filter", state.cashiers.map(function (c) { return { value: c.cashier_id, label: c.cashier_id + " · " + c.cashier_name }; }), "All cashiers");

    var q = $("tx-search").value.trim().toLowerCase();
    var fp = $("tx-payment-filter").value, fc = $("tx-cashier-filter").value, fs = $("tx-shift-filter").value;
    var rows = state.transactions.filter(function (t) {
      if (fp && t.payment_method !== fp) return false;
      if (fc && t.cashier_id !== fc) return false;
      if (fs && shiftOf(t.date_time) !== fs) return false;
      if (q) {
        var cu = customer(t.customer_id) || {}, ca = cashier(t.cashier_id) || {};
        var hay = [String(t.transaction_id), t.customer_id, cu.customer_name, t.cashier_id, ca.cashier_name, basketText(t.transaction_id)].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return a.date_time < b.date_time ? 1 : a.date_time > b.date_time ? -1 : b.transaction_id - a.transaction_id; });

    var rev = rows.reduce(function (s, t) { return s + totalOf(t.transaction_id); }, 0);
    $("tx-summary").innerHTML = "<span>Showing <strong>" + rows.length + "</strong> of " + state.transactions.length + " orders</span><span>Total <strong>" + idr(rev) + "</strong></span>";

    $("tx-table").innerHTML =
      "<thead><tr><th>Order</th><th>Customer &amp; cashier</th><th>Items</th><th>Payment</th><th class='num'>Total</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (t) {
        var cu = customer(t.customer_id), ca = cashier(t.cashier_id), sh = shiftOf(t.date_time);
        var tier = cu ? " · " + cu.membership_tier : "";
        var cashierLabel = ca ? ca.cashier_name : t.cashier_id;
        return "<tr>" +
          "<td class='cell-strong'>#" + t.transaction_id + "<span class='cell-sub'>" + esc(fmtDT(t.date_time) + " · " + sh) + "</span></td>" +
          "<td>" + esc((cu ? cu.customer_name : t.customer_id) + tier) + "<span class='cell-sub'>Cashier: " + esc(cashierLabel) + "</span></td>" +
          "<td class='wrap'>" + esc(basketText(t.transaction_id)) + "</td>" +
          "<td>" + tag(t.payment_method, PAYMENT_COLORS[t.payment_method]) + "</td>" +
          "<td class='num cell-strong'>" + idr(totalOf(t.transaction_id)) + "</td>" +
          "<td>" + actions("transaction", t.transaction_id, true) + "</td>" +
          "</tr>";
      }).join("") : "<tr><td colspan='6' class='empty'>No orders match your filters.</td></tr>") + "</tbody>";
  }

  function actions(type, id, withReceipt) {
    return "<div class='row-actions'>" +
      (withReceipt ? "<button class='act' data-act='receipt' data-type='" + type + "' data-id='" + esc(id) + "' type='button'>Receipt</button>" : "") +
      "<button class='act' data-act='edit' data-type='" + type + "' data-id='" + esc(id) + "' type='button'>Edit</button>" +
      "<button class='act danger' data-act='delete' data-type='" + type + "' data-id='" + esc(id) + "' type='button'>Delete</button></div>";
  }

  function itemSales() {
    var m = {};
    state.transaction_details.forEach(function (d) {
      var it = item(d.item_id); if (!it) return;
      var a = m[d.item_id] || (m[d.item_id] = { units: 0, rev: 0 });
      a.units += d.quantity;
      a.rev += d.quantity * it.unit_price_idr;
    });
    return m;
  }

  function renderItems() {
    var cats = [];
    state.items.forEach(function (i) { if (cats.indexOf(i.category) < 0) cats.push(i.category); });
    cats.sort();
    fillSelect("item-category-filter", cats.map(function (c) { return { value: c, label: c }; }), "All categories");
    var q = $("item-search").value.trim().toLowerCase(), fc = $("item-category-filter").value;
    var sales = itemSales();
    var rows = state.items.filter(function (i) {
      if (fc && i.category !== fc) return false;
      return !q || (i.item_id + " " + i.item_name + " " + i.category).toLowerCase().indexOf(q) >= 0;
    });
    $("item-table").innerHTML =
      "<thead><tr><th>ID</th><th>Item</th><th>Category</th><th class='num'>Unit price</th><th class='num'>Sold</th><th class='num'>Revenue</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (i) {
        var s = sales[i.item_id] || { units: 0, rev: 0 };
        return "<tr><td class='cell-strong'>" + esc(i.item_id) + "</td><td>" + esc(i.item_name) + "</td>" +
          "<td>" + tag(i.category, CATEGORY_COLORS[i.category]) + "</td>" +
          "<td class='num'>" + idr(i.unit_price_idr) + "</td><td class='num'>" + int(s.units) + "</td><td class='num cell-strong'>" + idr(s.rev) + "</td>" +
          "<td>" + actions("item", i.item_id) + "</td></tr>";
      }).join("") : "<tr><td colspan='7' class='empty'>No menu items found.</td></tr>") + "</tbody>";
  }

  function renderCustomers() {
    var q = $("customer-search").value.trim().toLowerCase(), ft = $("customer-tier-filter").value;
    var agg = {};
    state.transactions.forEach(function (t) {
      var a = agg[t.customer_id] || (agg[t.customer_id] = { orders: 0, spend: 0 });
      a.orders++;
      a.spend += totalOf(t.transaction_id);
    });
    var rows = state.customers.filter(function (c) {
      if (ft && c.membership_tier !== ft) return false;
      return !q || (c.customer_id + " " + c.customer_name + " " + c.customer_phone).toLowerCase().indexOf(q) >= 0;
    });
    $("customer-table").innerHTML =
      "<thead><tr><th>ID</th><th>Name</th><th>Phone</th><th>Membership</th><th class='num'>Orders</th><th class='num'>Total spend</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (c) {
        var a = agg[c.customer_id] || { orders: 0, spend: 0 };
        return "<tr><td class='cell-strong'>" + esc(c.customer_id) + "</td><td>" + esc(c.customer_name) + "</td><td>" + esc(c.customer_phone) + "</td>" +
          "<td>" + tag(c.membership_tier, TIER_COLORS[c.membership_tier]) + "</td>" +
          "<td class='num'>" + a.orders + "</td><td class='num cell-strong'>" + idr(a.spend) + "</td>" +
          "<td>" + actions("customer", c.customer_id) + "</td></tr>";
      }).join("") : "<tr><td colspan='7' class='empty'>No customers found.</td></tr>") + "</tbody>";
  }

  function renderCashiers() {
    var q = $("cashier-search").value.trim().toLowerCase();
    var agg = {};
    state.transactions.forEach(function (t) {
      var a = agg[t.cashier_id] || (agg[t.cashier_id] = { orders: 0, sales: 0 });
      a.orders++;
      a.sales += totalOf(t.transaction_id);
    });
    var rows = state.cashiers.filter(function (c) {
      return !q || (c.cashier_id + " " + c.cashier_name).toLowerCase().indexOf(q) >= 0;
    });
    $("cashier-table").innerHTML =
      "<thead><tr><th>ID</th><th>Name</th><th class='num'>Orders</th><th class='num'>Total sales</th><th class='num'>Avg. order</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (c) {
        var a = agg[c.cashier_id] || { orders: 0, sales: 0 };
        return "<tr><td class='cell-strong'>" + esc(c.cashier_id) + "</td><td>" + esc(c.cashier_name) + "</td>" +
          "<td class='num'>" + a.orders + "</td><td class='num cell-strong'>" + idr(a.sales) + "</td>" +
          "<td class='num'>" + (a.orders ? idr(a.sales / a.orders) : "—") + "</td>" +
          "<td>" + actions("cashier", c.cashier_id) + "</td></tr>";
      }).join("") : "<tr><td colspan='6' class='empty'>No cashiers found.</td></tr>") + "</tbody>";
  }

  function renderAnalytics() {
    var s = analyticsScope === "live" ? liveStats() : archiveStats();
    $("scope-note").textContent = analyticsScope === "live"
      ? "Showing active store records (" + int(s.orders) + " orders)"
      : "Historical season archive · " + ARCHIVE.period;

    var aov = s.orders ? s.revenue / s.orders : 0;
    $("an-kpis").innerHTML =
      kpi("Gross revenue", idr(s.revenue), int(s.orders) + " orders") +
      kpi("Average order", idr(aov), int(s.units) + " items sold") +
      kpi("Items per order", (s.orders ? s.units / s.orders : 0).toFixed(2), "Average units per ticket") +
      kpi("Multi-item orders", s.orders ? pct(s.multi / s.orders) : "0.0%", int(s.multi) + " orders with 2+ items");

    var topItems = s.items.slice(0, 8);
    var totalUnits = s.units || 1;
    $("an-items").innerHTML = topItems.length ? topItems.map(function (r) {
      return bar(r[0], r[1], totalUnits, int(r[1]) + " (" + pct(r[1] / totalUnits) + ")", "accent");
    }).join("") : "<p class='cell-sub'>No data.</p>";

    var totalRev = s.revenue || 1;
    $("an-categories").innerHTML = s.categories.length ? s.categories.map(function (c) {
      return bar(c[0], c[2], totalRev, pct(c[2] / totalRev) + " · " + idr(c[2]), CATEGORY_COLORS[c[0]] || "accent");
    }).join("") : "<p class='cell-sub'>No data.</p>";

    var totalOrders = s.orders || 1;
    var shiftHtml = "<div class='bar-group-title'>Time of day</div>" + SHIFTS.map(function (k) {
      var v = s.shifts[k] || 0;
      return bar(k, v, totalOrders, int(v) + " (" + pct(v / totalOrders) + ")", SHIFT_COLORS[k]);
    }).join("");
    shiftHtml += "<div class='bar-group-title'>Day of week</div>" + ["Weekday", "Weekend"].map(function (k) {
      var v = s.dayTypes[k] || 0;
      return bar(k, v, totalOrders, int(v) + " (" + pct(v / totalOrders) + ")", k === "Weekend" ? "rose" : "slate");
    }).join("");
    $("an-shifts").innerHTML = shiftHtml;

    $("an-payments").innerHTML =
      "<div class='bar-group-title'>Payment method</div>" + PAYMENTS.map(function (k) {
        var v = s.payments[k] || 0;
        return bar(k, v, totalOrders, int(v) + " (" + pct(v / totalOrders) + ")", PAYMENT_COLORS[k]);
      }).join("") +
      "<div class='bar-group-title'>Customer tier</div>" + TIERS.map(function (k) {
        var v = s.tiers[k] || 0;
        return bar(k, v, totalOrders, int(v) + " (" + pct(v / totalOrders) + ")", TIER_COLORS[k]);
      }).join("");

    $("an-cashiers").innerHTML = s.cashiers.map(function (c) {
      return bar(c[0], c[2], totalRev, pct(c[2] / totalRev) + " · " + idr(c[2]), "slate");
    }).join("");
  }

  var RENDERERS = {
    dashboard: renderDashboard,
    transactions: renderTransactions,
    items: renderItems,
    customers: renderCustomers,
    cashiers: renderCashiers,
    analytics: renderAnalytics
  };

  function showPage(p) {
    currentPage = p;
    Object.keys(PAGE_META).forEach(function (k) { $("page-" + k).classList.toggle("hidden", k !== p); });
    document.querySelectorAll(".nav-item").forEach(function (b) { b.classList.toggle("active", b.dataset.page === p); });
    $("page-title").textContent = PAGE_META[p].title;
    $("page-subtitle").textContent = PAGE_META[p].sub;
    RENDERERS[p]();
    window.scrollTo(0, 0);
  }
  function rerender() { RENDERERS[currentPage](); }

  // ---------- Receipt ----------
  function openReceipt(txId) {
    var t = tx(txId); if (!t) return;
    var cu = customer(t.customer_id), ca = cashier(t.cashier_id), ls = linesOf(txId);
    var sh = shiftOf(t.date_time);
    $("receipt-body").innerHTML =
      "<div class='receipt'><div class='receipt-head'><div class='r-brand'>ohMyCafe</div><div class='r-sub'>Order receipt</div></div>" +
      "<hr class='r-divider'>" +
      "<dl class='r-meta'>" +
      "<dt>Order</dt><dd>#" + t.transaction_id + "</dd>" +
      "<dt>Date</dt><dd>" + esc(fmtDT(t.date_time)) + "</dd>" +
      "<dt>Shift</dt><dd>" + esc(sh + " · " + dayTypeOf(t.date_time)) + "</dd>" +
      "<dt>Customer</dt><dd>" + esc(cu ? cu.customer_name : t.customer_id) + "</dd>" +
      "<dt>Cashier</dt><dd>" + esc(ca ? ca.cashier_name : t.cashier_id) + "</dd>" +
      "<dt>Payment</dt><dd>" + esc(t.payment_method) + "</dd>" +
      "</dl>" +
      "<hr class='r-divider'>" +
      "<table class='r-items'><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Subtotal</th></tr></thead><tbody>" +
      ls.map(function (l) {
        return "<tr><td>" + esc(l.name) + "<span class='r-cat'>" + esc(l.category) + "</span></td><td>" + l.qty + "</td><td>" + idr(l.price) + "</td><td>" + idr(l.subtotal) + "</td></tr>";
      }).join("") + "</tbody></table>" +
      "<hr class='r-divider'><div class='r-total'><span>Total</span><span>" + idr(totalOf(txId)) + "</span></div>" +
      "<div class='receipt-foot'>Thank you for visiting ohMyCafe</div></div>" +
      "<div class='receipt-actions'><button class='btn btn-secondary' data-r='close' type='button'>Close</button>" +
      "<button class='btn btn-primary' data-r='edit' data-id='" + txId + "' type='button'>Edit order</button></div>";
    $("receipt-modal").showModal();
  }

  // ---------- Forms ----------
  function field(label, inner, cls, hint) {
    return "<div class='field " + (cls || "") + "'><label>" + esc(label) + "</label>" + inner + (hint ? "<span class='hint'>" + esc(hint) + "</span>" : "") + "</div>";
  }
  function inputHtml(name, value, opts) {
    opts = opts || {};
    return "<input class='input' name='" + name + "' value='" + esc(value) + "'" +
      (opts.type ? " type='" + opts.type + "'" : "") +
      (opts.readonly ? " readonly" : "") +
      (opts.min != null ? " min='" + opts.min + "'" : "") +
      (opts.step ? " step='" + opts.step + "'" : "") +
      (opts.list ? " list='" + opts.list + "'" : "") +
      (opts.placeholder ? " placeholder='" + esc(opts.placeholder) + "'" : "") + ">";
  }
  function selectHtml(name, options, value) {
    return "<select class='input' name='" + name + "'>" + options.map(function (o) {
      return "<option value='" + esc(o.value) + "'" + (o.value === value ? " selected" : "") + ">" + esc(o.label) + "</option>";
    }).join("") + "</select>";
  }

  function lineRowHtml(itemId, qty) {
    var opts = state.items.map(function (i) {
      return "<option value='" + esc(i.item_id) + "' data-price='" + i.unit_price_idr + "'" + (i.item_id === itemId ? " selected" : "") + ">" +
        esc(i.item_name + " — " + idr(i.unit_price_idr)) + "</option>";
    }).join("");
    return "<div class='line-row'>" +
      "<select class='input' data-line='item'>" + opts + "</select>" +
      "<input class='input' data-line='qty' type='number' min='1' step='1' value='" + qty + "' aria-label='Quantity'>" +
      "<span class='line-sub' data-line='sub'>Rp 0</span>" +
      "<button class='icon-btn danger' type='button' data-line='remove' aria-label='Remove item'>" + REMOVE_ICON + "</button>" +
      "</div>";
  }

  function updateOrderSaveState() {
    if (!formCtx || formCtx.type !== "transaction") {
      $("modal-save").disabled = false;
      return;
    }
    var rows = document.querySelectorAll("#line-rows .line-row");
    var emptyEl = $("lines-empty");
    if (emptyEl) emptyEl.classList.toggle("hidden", rows.length > 0);
    var valid = rows.length > 0;
    rows.forEach(function (row) {
      var q = Number(row.querySelector("[data-line=qty]").value);
      if (!(q >= 1) || q !== Math.floor(q)) valid = false;
    });
    $("modal-save").disabled = !valid;
  }

  function recalcLines() {
    var total = 0;
    document.querySelectorAll("#line-rows .line-row").forEach(function (row) {
      var sel = row.querySelector("[data-line=item]");
      var q = parseInt(row.querySelector("[data-line=qty]").value, 10);
      var price = sel.options[sel.selectedIndex] ? +sel.options[sel.selectedIndex].dataset.price : 0;
      var sub = (q > 0 ? q : 0) * price;
      row.querySelector("[data-line=sub]").textContent = idr(sub);
      total += sub;
    });
    var el = $("lines-total");
    if (el) el.textContent = idr(total);
    updateOrderSaveState();
  }

  function openForm(type, id) {
    var editing = id != null;
    var rec = null, fieldsHtml = "";
    formCtx = { type: type, id: id, editing: editing };
    $("modal-error").classList.add("hidden");
    $("modal-save").disabled = false;

    if (type === "item") {
      rec = editing ? item(id) : { item_id: nextId("item"), item_name: "", category: "", unit_price_idr: "" };
      var cats = [];
      state.items.forEach(function (i) { if (cats.indexOf(i.category) < 0) cats.push(i.category); });
      fieldsHtml =
        field("Item ID", inputHtml("item_id", rec.item_id, { readonly: editing }), "", editing ? "" : "Example: " + ID_RULES.item.label) +
        field("Item name", inputHtml("item_name", rec.item_name, { placeholder: "e.g. Croissant" })) +
        field("Category", inputHtml("category", rec.category, { list: "cat-list", placeholder: "e.g. Bakery & Pastry" })) +
        "<datalist id='cat-list'>" + cats.map(function (c) { return "<option value='" + esc(c) + "'>"; }).join("") + "</datalist>" +
        field("Unit price (IDR)", inputHtml("unit_price_idr", rec.unit_price_idr, { type: "number", min: 0, step: 500 }));
    } else if (type === "customer") {
      rec = editing ? customer(id) : { customer_id: nextId("customer"), customer_name: "", customer_phone: "", membership_tier: "Regular" };
      fieldsHtml =
        field("Customer ID", inputHtml("customer_id", rec.customer_id, { readonly: editing }), "", editing ? "" : "Example: " + ID_RULES.customer.label) +
        field("Full name", inputHtml("customer_name", rec.customer_name)) +
        field("Phone number", inputHtml("customer_phone", rec.customer_phone, { placeholder: "08xx-xxxx-xxxx" })) +
        field("Membership tier", selectHtml("membership_tier", TIERS.map(function (t) { return { value: t, label: t }; }), rec.membership_tier));
    } else if (type === "cashier") {
      rec = editing ? cashier(id) : { cashier_id: nextId("cashier"), cashier_name: "" };
      fieldsHtml =
        field("Cashier ID", inputHtml("cashier_id", rec.cashier_id, { readonly: editing }), "", editing ? "" : "Example: " + ID_RULES.cashier.label) +
        field("Full name", inputHtml("cashier_name", rec.cashier_name));
    } else if (type === "transaction") {
      if (!state.customers.length || !state.cashiers.length || !state.items.length) {
        showNotice("Please make sure at least one customer, cashier, and menu item exist first.", "error");
        return;
      }
      rec = editing ? tx(id) : {
        transaction_id: nextTxId(),
        date_time: nowDT().replace("T", " "),
        customer_id: state.customers[0].customer_id,
        cashier_id: state.cashiers[0].cashier_id,
        payment_method: "Cash"
      };
      var pays = PAYMENTS.slice();
      if (pays.indexOf(rec.payment_method) < 0) pays.push(rec.payment_method);
      var ls = editing
        ? state.transaction_details.filter(function (d) { return d.transaction_id === id; })
        : [{ item_id: state.items[0].item_id, quantity: 1 }];

      fieldsHtml =
        field("Order number", inputHtml("transaction_id", rec.transaction_id, { type: "number", min: 1, step: 1, readonly: editing })) +
        field("Date & time", inputHtml("date_time", toInputDT(rec.date_time), { type: "datetime-local" })) +
        field("Customer", selectHtml("customer_id", state.customers.map(function (c) { return { value: c.customer_id, label: c.customer_id + " · " + c.customer_name }; }), rec.customer_id)) +
        field("Cashier", selectHtml("cashier_id", state.cashiers.map(function (c) { return { value: c.cashier_id, label: c.cashier_id + " · " + c.cashier_name }; }), rec.cashier_id)) +
        field("Payment method", selectHtml("payment_method", pays.map(function (p) { return { value: p, label: p }; }), rec.payment_method), "full") +
        "<div class='lines'>" +
          "<div class='lines-head'><span>Order items</span><button class='btn btn-secondary btn-sm' type='button' id='add-line'>+ Add item</button></div>" +
          "<div id='line-rows'>" + ls.map(function (d) { return lineRowHtml(d.item_id, d.quantity); }).join("") + "</div>" +
          "<div id='lines-empty' class='lines-empty hidden'>No items added yet. Click <strong>+ Add item</strong> above.</div>" +
          "<div class='lines-total'><span>Order total</span><span id='lines-total'>Rp 0</span></div>" +
        "</div>";
    }

    $("modal-title").textContent = (editing ? "Edit " : "New ") + ({ item: "menu item", customer: "customer", cashier: "cashier", transaction: "order" })[type];
    $("modal-body").innerHTML = "<div class='form-grid'>" + fieldsHtml + "</div>";
    $("modal-body").scrollTop = 0;
    if (type === "transaction") recalcLines();
    $("modal").showModal();
  }

  function formError(msg) {
    var e = $("modal-error");
    e.textContent = msg;
    e.classList.remove("hidden");
  }

  function submitForm(ev) {
    ev.preventDefault();
    if (!formCtx) return;
    var f = $("modal-form");
    var v = function (n) { var el = f.elements[n]; return el ? el.value.trim() : ""; };
    var t = formCtx.type, editing = formCtx.editing;

    if (t === "item") {
      var iid = v("item_id").toUpperCase();
      if (!ID_RULES.item.re.test(iid)) return formError("Use format ITM-XX (for example " + ID_RULES.item.label + ").");
      if (!editing && item(iid)) return formError("Item ID " + iid + " is already in use.");
      if (!v("item_name")) return formError("Item name is required.");
      if (!v("category")) return formError("Category is required.");
      var price = Number(v("unit_price_idr"));
      if (v("unit_price_idr") === "" || !isFinite(price) || price < 0) return formError("Enter a valid price (0 or more).");
      var rec = { item_id: iid, item_name: v("item_name"), category: v("category"), unit_price_idr: Math.round(price) };
      if (editing) state.items[state.items.findIndex(function (x) { return x.item_id === iid; })] = rec;
      else state.items.push(rec);
    } else if (t === "customer") {
      var cid = v("customer_id").toUpperCase();
      if (!ID_RULES.customer.re.test(cid)) return formError("Use format CUST-XXX (for example " + ID_RULES.customer.label + ").");
      if (!editing && customer(cid)) return formError("Customer ID " + cid + " is already in use.");
      if (!v("customer_name")) return formError("Customer name is required.");
      var crec = { customer_id: cid, customer_name: v("customer_name"), customer_phone: v("customer_phone"), membership_tier: v("membership_tier") };
      if (editing) state.customers[state.customers.findIndex(function (x) { return x.customer_id === cid; })] = crec;
      else state.customers.push(crec);
    } else if (t === "cashier") {
      var eid = v("cashier_id").toUpperCase();
      if (!ID_RULES.cashier.re.test(eid)) return formError("Use format EMP-XX (for example " + ID_RULES.cashier.label + ").");
      if (!editing && cashier(eid)) return formError("Cashier ID " + eid + " is already in use.");
      if (!v("cashier_name")) return formError("Cashier name is required.");
      var erec = { cashier_id: eid, cashier_name: v("cashier_name") };
      if (editing) state.cashiers[state.cashiers.findIndex(function (x) { return x.cashier_id === eid; })] = erec;
      else state.cashiers.push(erec);
    } else if (t === "transaction") {
      var rows = document.querySelectorAll("#line-rows .line-row");
      if (!rows.length) {
        updateOrderSaveState();
        return;
      }
      var tid = parseInt(v("transaction_id"), 10);
      if (!(tid > 0)) return formError("Order number must be a positive whole number.");
      if (!editing && tx(tid)) return formError("Order #" + tid + " already exists.");
      var dt = v("date_time");
      if (!dt) return formError("Date & time is required.");
      var merged = {}, order = [];
      for (var i = 0; i < rows.length; i++) {
        var iid2 = rows[i].querySelector("[data-line=item]").value;
        var q = Number(rows[i].querySelector("[data-line=qty]").value);
        if (!(q >= 1) || q !== Math.floor(q)) return formError("Quantity must be at least 1.");
        if (!(iid2 in merged)) { merged[iid2] = 0; order.push(iid2); }
        merged[iid2] += q;
      }
      var trec = {
        transaction_id: tid,
        date_time: dt.replace("T", " ").slice(0, 16),
        customer_id: v("customer_id"),
        cashier_id: v("cashier_id"),
        payment_method: v("payment_method")
      };
      if (editing) {
        state.transactions[state.transactions.findIndex(function (x) { return x.transaction_id === tid; })] = trec;
        state.transaction_details = state.transaction_details.filter(function (d) { return d.transaction_id !== tid; });
      } else {
        state.transactions.push(trec);
      }
      order.forEach(function (k) {
        state.transaction_details.push({ transaction_id: tid, item_id: k, quantity: merged[k] });
      });
    }

    save();
    $("modal").close();
    var names = { item: "Menu item", customer: "Customer", cashier: "Cashier", transaction: "Order" };
    showNotice(names[t] + (editing ? " updated." : " saved."), "success");
    formCtx = null;
    rerender();
  }

  // ---------- Delete ----------
  function doDelete(type, id) {
    if (type === "item") {
      var n = state.transaction_details.filter(function (d) { return d.item_id === id; }).length;
      if (n) return showNotice("Cannot delete " + id + " because it is used in " + n + " existing order" + (n === 1 ? "" : "s") + ".", "error");
      if (!confirm("Delete menu item " + id + "?")) return;
      state.items = state.items.filter(function (x) { return x.item_id !== id; });
    } else if (type === "customer") {
      var nc = state.transactions.filter(function (t) { return t.customer_id === id; }).length;
      if (nc) return showNotice("Cannot delete " + id + " because this customer has " + nc + " existing order" + (nc === 1 ? "" : "s") + ".", "error");
      if (!confirm("Delete customer " + id + "?")) return;
      state.customers = state.customers.filter(function (x) { return x.customer_id !== id; });
    } else if (type === "cashier") {
      var ne = state.transactions.filter(function (t) { return t.cashier_id === id; }).length;
      if (ne) return showNotice("Cannot delete " + id + " because this cashier is assigned to " + ne + " order" + (ne === 1 ? "" : "s") + ".", "error");
      if (!confirm("Delete cashier " + id + "?")) return;
      state.cashiers = state.cashiers.filter(function (x) { return x.cashier_id !== id; });
    } else if (type === "transaction") {
      var tid = Number(id);
      if (!confirm("Delete order #" + tid + "?")) return;
      state.transactions = state.transactions.filter(function (x) { return x.transaction_id !== tid; });
      state.transaction_details = state.transaction_details.filter(function (d) { return d.transaction_id !== tid; });
    }
    save();
    showNotice("Deleted " + (type === "transaction" ? "order #" + id : id) + ".", "success");
    rerender();
  }

  function resetDemo() {
    if (!confirm("Restore the default sample data? Any local changes will be cleared.")) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state = clone(window.SEED_DATA);
    rerender();
    showNotice("Sample data restored.", "success");
  }

  // ---------- Events ----------
  function bind() {
    document.addEventListener("click", function (ev) {
      var el = ev.target.closest("button, [data-goto], [data-new]");
      if (!el) return;
      if (el.dataset.page) return showPage(el.dataset.page);
      if (el.dataset.goto) return showPage(el.dataset.goto);
      if (el.dataset.new) return openForm(el.dataset.new);
      if (el.dataset.act) {
        var type = el.dataset.type, id = type === "transaction" ? Number(el.dataset.id) : el.dataset.id;
        if (el.dataset.act === "receipt") return openReceipt(id);
        if (el.dataset.act === "edit") return openForm(type, id);
        if (el.dataset.act === "delete") return doDelete(type, id);
      }
      if (el.dataset.scope) {
        analyticsScope = el.dataset.scope;
        document.querySelectorAll(".seg").forEach(function (b) {
          var on = b.dataset.scope === analyticsScope;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", on);
        });
        return renderAnalytics();
      }
      if (el.dataset.r === "close") return $("receipt-modal").close();
      if (el.dataset.r === "edit") {
        var rid = Number(el.dataset.id);
        $("receipt-modal").close();
        return openForm("transaction", rid);
      }
      if (el.id === "btn-new-order") return openForm("transaction");
      if (el.id === "btn-reset-side" || el.id === "btn-reset-top") return resetDemo();
      if (el.id === "modal-close" || el.id === "modal-cancel") return $("modal").close();
      if (el.id === "add-line") {
        $("modal-error").classList.add("hidden");
        $("line-rows").insertAdjacentHTML("beforeend", lineRowHtml(state.items[0].item_id, 1));
        recalcLines();
        var mb = $("modal-body");
        mb.scrollTop = mb.scrollHeight;
        return;
      }
      if (el.dataset.line === "remove") {
        el.closest(".line-row").remove();
        $("modal-error").classList.add("hidden");
        recalcLines();
      }
    });

    $("modal-body").addEventListener("input", function (ev) { if (ev.target.dataset.line) recalcLines(); });
    $("modal-body").addEventListener("change", function (ev) { if (ev.target.dataset.line) recalcLines(); });
    $("modal-form").addEventListener("submit", submitForm);

    ["tx-search", "tx-payment-filter", "tx-cashier-filter", "tx-shift-filter"].forEach(function (id) {
      $(id).addEventListener("input", renderTransactions);
    });
    ["item-search", "item-category-filter"].forEach(function (id) { $(id).addEventListener("input", renderItems); });
    ["customer-search", "customer-tier-filter"].forEach(function (id) { $(id).addEventListener("input", renderCustomers); });
    $("cashier-search").addEventListener("input", renderCashiers);
    $("receipt-modal").addEventListener("click", function (ev) { if (ev.target === $("receipt-modal")) $("receipt-modal").close(); });
  }

  bind();
  showPage("dashboard");
})();
