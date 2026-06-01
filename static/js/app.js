const state = {
  metadata: {},
  products: [],
  recommendations: [],
  related: [],
  trending: [],
  recent: [],
  wishlist: [],
  cart: { items: [], summary: { subtotal: 0, delivery_charge: 0, total: 0, count: 0 } },
  orders: [],
  settings: {},
  orderFilter: "all",
  checkout: { source: "cart", productId: null, items: [], summary: {} },
  user: null,
  authMode: "login",
  activeCategory: "all",
  sort: "recommended",
  search: "",
  preferences: {
    gender: "Unisex",
    categories: ["Hoodies"],
    styles: ["Streetwear", "Oversized"],
    colors: ["Black"],
    brands: ["Nike"],
    interests: ["athleisure", "minimal"],
    budget_min: 50,
    budget_max: 220
  }
};

const selectors = {
  categoryChips: "#categoryChips",
  styleChips: "#styleChips",
  colorChips: "#colorChips",
  brandChips: "#brandChips",
  interestChips: "#interestChips",
  genderGroup: "#genderGroup",
  recommendationGrid: "#recommendationGrid",
  catalogGrid: "#catalogGrid",
  categoryTabs: "#categoryTabs",
  trendingGrid: "#trendingGrid",
  wishlistGrid: "#wishlistGrid",
  wishlistFullGrid: "#wishlistFullGrid",
  wishlistCount: "#wishlistCount",
  cartList: "#cartList",
  cartCount: "#cartCount",
  cartSubtotal: "#cartSubtotal",
  cartDelivery: "#cartDelivery",
  cartTotal: "#cartTotal",
  ordersList: "#ordersList",
  recentGrid: "#recentGrid",
  preferenceSummary: "#preferenceSummary",
  confidencePill: "#confidencePill",
  averageMatch: "#averageMatch",
  signalCount: "#signalCount",
  catalogCount: "#catalogCount",
  categoryAnalysis: "#categoryAnalysis",
  styleCloud: "#styleCloud",
  searchInput: "#searchInput",
  suggestions: "#suggestions",
  sortSelect: "#sortSelect",
  authButton: "#authButton",
  logoutButton: "#logoutButton",
  authModal: "#authModal",
  authForm: "#authForm",
  authName: "#authName",
  authEmail: "#authEmail",
  authPassword: "#authPassword",
  authError: "#authError",
  authSubmitLabel: "#authSubmitLabel",
  productDrawer: "#productDrawer",
  drawerContent: "#drawerContent",
  checkoutDrawer: "#checkoutDrawer",
  checkoutContent: "#checkoutContent",
  toast: "#toast"
};

const pageIds = new Set(["recommendations", "catalog", "wishlist", "cart", "orders", "settings"]);

const colorMap = {
  Black: "#050505",
  Charcoal: "#34312f",
  Olive: "#66724a",
  White: "#f7f2e8",
  Champagne: "#dbc48d",
  Ivory: "#f4ead7",
  Camel: "#b88958",
  Gold: "#d8ae62",
  Tan: "#b98356",
  Red: "#bc2335",
  Taupe: "#93806b",
  Blue: "#516f9f",
  Indigo: "#243a63",
  Beige: "#d4c0a1",
  Graphite: "#4b4d50",
  Rose: "#c68692",
  Emerald: "#237564"
};

const paymentMethods = [
  { type: "Visa card", label: "Visa", icon: "credit-card", hint: "Visa debit or credit card" },
  { type: "Mastercard", label: "Mastercard", icon: "badge-check", hint: "Mastercard debit or credit card" },
  { type: "Bank account", label: "Bank", icon: "landmark", hint: "Direct bank account payment" },
  { type: "Digital wallet", label: "Wallet", icon: "wallet", hint: "Digital wallet payment" },
  { type: "Cash on delivery", label: "Cash", icon: "banknote", hint: "Pay when the order arrives" }
];

const $ = (selector) => document.querySelector(selector);

function closestFromEvent(event, selector) {
  const target = event.target;
  return target && typeof target.closest === "function" ? target.closest(selector) : null;
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function escapeHtml(value = "") {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function cleanValue(value, fallback = "") {
  if (value === null || value === undefined || value === "null") {
    return fallback;
  }
  return value;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request failed");
  }
  return payload;
}

function setLoading(container, label = "Loading") {
  container.innerHTML = `<div class="empty-state"><i data-lucide="loader-circle"></i><span>${label}</span></div>`;
  refreshIcons();
}

function selectedCount() {
  return ["categories", "styles", "colors", "brands", "interests"].reduce(
    (total, key) => total + state.preferences[key].length,
    state.preferences.gender ? 1 : 0
  );
}

function togglePreference(key, value) {
  const values = new Set(state.preferences[key]);
  if (values.has(value)) {
    values.delete(value);
  } else {
    values.add(value);
  }
  state.preferences[key] = [...values];
  renderPreferenceControls();
  updateRecommendations();
}

function renderPreferenceControls() {
  renderSegmented(state.metadata.genders || [], selectors.genderGroup);
  renderChips(state.metadata.categories || [], selectors.categoryChips, "categories");
  renderChips(state.metadata.styles || [], selectors.styleChips, "styles");
  renderChips(state.metadata.brands || [], selectors.brandChips, "brands");
  renderChips((state.metadata.interests || []).slice(0, 22), selectors.interestChips, "interests");
  renderColorChips(state.metadata.colors || [], selectors.colorChips);
  $("#budgetMin").value = state.preferences.budget_min;
  $("#budgetMax").value = state.preferences.budget_max;
  refreshIcons();
}

function renderSegmented(values, selector) {
  const container = $(selector);
  container.innerHTML = values
    .map((value) => {
      const active = state.preferences.gender === value ? "active" : "";
      return `<button class="chip ${active}" data-gender="${escapeHtml(value)}">${escapeHtml(value)}</button>`;
    })
    .join("");
}

function renderChips(values, selector, key) {
  const selected = new Set(state.preferences[key]);
  $(selector).innerHTML = values
    .map((value) => {
      const active = selected.has(value) ? "active" : "";
      return `<button class="chip ${active}" data-pref-key="${key}" data-pref-value="${escapeHtml(value)}">${escapeHtml(value)}</button>`;
    })
    .join("");
}

function renderColorChips(values, selector) {
  const selected = new Set(state.preferences.colors);
  $(selector).innerHTML = values
    .map((value) => {
      const active = selected.has(value) ? "active" : "";
      const swatch = colorMap[value] || "#d8ae62";
      return `<button class="chip swatch ${active}" style="--swatch: ${swatch}" data-pref-key="colors" data-pref-value="${escapeHtml(value)}">${escapeHtml(value)}</button>`;
    })
    .join("");
}

function updatePreferenceSummary(analysis) {
  const chips = [
    state.preferences.gender,
    ...state.preferences.categories,
    ...state.preferences.styles,
    ...state.preferences.colors,
    ...state.preferences.brands,
    `$${state.preferences.budget_min}-$${state.preferences.budget_max}`
  ].filter(Boolean);

  $(selectors.preferenceSummary).innerHTML = `<span>${escapeHtml(chips.slice(0, 8).join(" / ") || "Style profile awaiting selection")}</span>`;
  $(selectors.signalCount).textContent = selectedCount();

  if (analysis) {
    $(selectors.averageMatch).textContent = `${analysis.average_match}%`;
    $(selectors.confidencePill).textContent = `${analysis.average_match}% profile confidence`;
    $(selectors.categoryAnalysis).textContent = analysis.top_categories.length
      ? analysis.top_categories.map(([name, count]) => `${name} (${count})`).join(", ")
      : "Awaiting profile";
    $(selectors.styleCloud).textContent = analysis.style_cloud.length
      ? analysis.style_cloud.map(([name]) => name).slice(0, 7).join(", ")
      : "No signals yet";
  }
}

function productCard(product, context = "catalog") {
  const match = product.match ? `${product.match}%` : "";
  const tags = [...product.styles, ...product.tags].slice(0, 4);
  const userRating = product.user_rating || 0;
  return `
    <article class="product-card" data-product-id="${escapeHtml(product.id)}">
      <div class="product-media">
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
        ${match ? `<span class="match-badge">${match} Match</span>` : ""}
        <span class="collection-badge">${escapeHtml(product.collection)}</span>
        <div class="card-actions">
          <button class="icon-button ${product.in_wishlist ? "active" : ""}" data-action="wishlist" title="${product.in_wishlist ? "Remove from wishlist" : "Save to wishlist"}" aria-label="${product.in_wishlist ? "Remove from wishlist" : "Save to wishlist"}">
            <i data-lucide="heart"></i>
          </button>
          <button class="icon-button ${product.in_cart ? "active" : ""}" data-action="cart" title="Add to cart" aria-label="Add to cart">
            <i data-lucide="shopping-cart"></i>
          </button>
        </div>
      </div>
      <div class="product-body">
        <div class="product-meta">
          <span>${escapeHtml(product.brand)}</span>
          <span class="price">$${product.price}</span>
        </div>
        <h3>${escapeHtml(product.name)}</h3>
        <p>${escapeHtml(product.description)}</p>
        ${product.match ? `<div class="confidence-bar" title="${escapeHtml(product.explanation || "")}" style="--confidence: ${product.match}%"><span></span></div>` : ""}
        <div class="product-tags">
          ${tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}
        </div>
        <button class="ghost-button product-save-button ${product.in_wishlist ? "active" : ""}" data-action="wishlist">
          <i data-lucide="${product.in_wishlist ? "heart-check" : "heart"}"></i>
          <span>${product.in_wishlist ? "Saved in Wishlist" : "Save to Wishlist"}</span>
        </button>
        <div class="shop-actions">
          <button class="ghost-button" data-action="cart">
            <i data-lucide="shopping-cart"></i>
            <span>${product.in_cart ? `In cart (${product.cart_quantity})` : "Add to Cart"}</span>
          </button>
          <button class="primary-button" data-buy-now="${escapeHtml(product.id)}">
            <i data-lucide="zap"></i>
            <span>Buy Now</span>
          </button>
        </div>
        <div class="rating-row">
          <span>${product.rating.toFixed(1)} rated</span>
          <div class="stars" data-rating-for="${escapeHtml(product.id)}">
            ${[1, 2, 3, 4, 5]
              .map(
                (value) =>
                  `<button class="${value <= userRating ? "active" : ""}" data-action="rate" data-rating="${value}" aria-label="Rate ${value}"><i data-lucide="star"></i></button>`
              )
              .join("")}
          </div>
        </div>
      </div>
    </article>
  `;
}

function miniCard(product) {
  return `
    <article class="mini-card" data-product-id="${escapeHtml(product.id)}">
      <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
      <div>
        <strong>${escapeHtml(product.name)}</strong>
        <span>${escapeHtml(product.brand)} / $${product.price}</span>
      </div>
    </article>
  `;
}

function emptyState(label) {
  return `<div class="empty-state"><i data-lucide="sparkles"></i><span>${escapeHtml(label)}</span></div>`;
}

function money(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function showToast(message) {
  const toast = $(selectors.toast);
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

function paymentMethodButtons(selectedType, scope) {
  const selected = cleanValue(selectedType) || "Visa card";
  return paymentMethods
    .map(
      (method) => `
        <button class="payment-method ${method.type === selected ? "active" : ""}" type="button" data-payment-method="${escapeHtml(method.type)}" data-payment-scope="${scope}">
          <i data-lucide="${method.icon}"></i>
          <span>
            <strong>${escapeHtml(method.label)}</strong>
            <small>${escapeHtml(method.hint)}</small>
          </span>
        </button>
      `
    )
    .join("");
}

function updatePaymentMethod(scope, type) {
  if (scope === "settings") {
    $("#payType").value = type;
    renderSettingsPaymentMethods(type);
    syncSettingsPaymentFields(type);
  }
  if (scope === "checkout") {
    const input = document.querySelector("[name='payment_type']");
    if (input) input.value = type;
    const nextPayment = { ...(state.checkout.payment || {}), payment_type: type };
    if (type === "Cash on delivery") {
      nextPayment.account_number_mask = "";
    }
    state.checkout.payment = nextPayment;
    renderCheckoutPaymentMethods(type);
    syncCheckoutPaymentFields(type);
  }
  refreshIcons();
}

function renderSettingsPaymentMethods(selectedType = "Visa card") {
  const container = $("#settingsPaymentMethods");
  if (!container) return;
  container.innerHTML = paymentMethodButtons(selectedType, "settings");
  refreshIcons();
}

function renderCheckoutPaymentMethods(selectedType = "Visa card") {
  const container = $("#checkoutPaymentMethods");
  if (!container) return;
  container.innerHTML = paymentMethodButtons(selectedType, "checkout");
  refreshIcons();
}

function paymentProfile(type) {
  if (type === "Cash on delivery") {
    return {
      isCash: true,
      nameLabel: "Receiver name",
      namePlaceholder: "No account name required",
      numberLabel: "Payment number",
      numberPlaceholder: "No card details required",
      numberInputMode: "text",
      expiryLabel: "Not required",
      expiryPlaceholder: "",
      securityLabel: "Not required",
      securityPlaceholder: "",
      securityType: "text",
      securityInputMode: "text",
      intro: "Cash on delivery does not need card, bank, or wallet details.",
      assurance: "No card details required. Payment will be collected when the order arrives.",
      support: "Payment will be collected at delivery"
    };
  }
  if (type === "Bank account") {
    return {
      isCash: false,
      nameLabel: "Account holder name",
      namePlaceholder: "Full name on bank account",
      numberLabel: "Bank account number",
      numberPlaceholder: "Enter bank account number",
      numberInputMode: "numeric",
      expiryLabel: "Bank name",
      expiryPlaceholder: "Example: Commercial Bank",
      securityLabel: "Branch or reference",
      securityPlaceholder: "Branch name or transfer reference",
      securityType: "text",
      securityInputMode: "text",
      intro: "Bank payments use the account holder name, account number, bank name, and branch or transfer reference.",
      assurance: "Enter the bank account details for payment verification.",
      support: "Direct bank account payment"
    };
  }
  if (type === "Digital wallet") {
    return {
      isCash: false,
      nameLabel: "Wallet holder name",
      namePlaceholder: "Full name on wallet",
      numberLabel: "Wallet number or ID",
      numberPlaceholder: "Enter wallet number or ID",
      numberInputMode: "text",
      expiryLabel: "Wallet provider",
      expiryPlaceholder: "Example: PayPal, Apple Pay, FriMi",
      securityLabel: "Wallet PIN or reference",
      securityPlaceholder: "Optional payment reference",
      securityType: "text",
      securityInputMode: "text",
      intro: "Wallet payments use the wallet holder name, wallet number or ID, provider, and optional payment reference.",
      assurance: "Enter the wallet details for digital payment verification.",
      support: "Digital wallet payment"
    };
  }
  return {
    isCash: false,
    nameLabel: "Cardholder name",
    namePlaceholder: "Full name on card",
    numberLabel: "Card number",
    numberPlaceholder: "Enter card number",
    numberInputMode: "numeric",
    expiryLabel: "Expiry date",
    expiryPlaceholder: "MM/YY",
    securityLabel: "Security code",
    securityPlaceholder: "CVV",
    securityType: "password",
    securityInputMode: "numeric",
    intro: "Card payments use the cardholder name, card number, expiry date, and CVV.",
    assurance: "Enter the card details to place this order securely.",
    support: "Visa and Mastercard card payment"
  };
}

function syncCheckoutPaymentFields(type) {
  const copy = paymentProfile(type);
  const fields = $("#checkoutPaymentFields");
  const accountName = document.querySelector("[name='account_name']");
  const accountNumber = document.querySelector("[name='account_number']");
  const expiry = document.querySelector("[name='expiry']");
  const securityCode = document.querySelector("[name='security_code']");
  const assurance = $("#paymentPrimaryAssurance");
  const support = $("#paymentSupportNote");
  const nameLabel = $("#paymentNameLabel");
  const numberLabel = $("#paymentNumberLabel");
  const expiryLabel = $("#paymentExpiryLabel");
  const securityLabel = $("#paymentSecurityLabel");

  if (fields) fields.classList.toggle("hidden", copy.isCash);
  if (accountName) {
    accountName.required = !copy.isCash;
    accountName.disabled = copy.isCash;
    accountName.placeholder = copy.namePlaceholder;
  }
  if (accountNumber) {
    const savedMask = cleanValue(state.checkout.payment?.account_number_mask);
    accountNumber.required = !copy.isCash && !savedMask;
    accountNumber.disabled = copy.isCash;
    accountNumber.placeholder = savedMask ? `Saved: ${savedMask}` : copy.numberPlaceholder;
    accountNumber.inputMode = copy.numberInputMode;
  }
  if (expiry) {
    expiry.required = false;
    expiry.disabled = copy.isCash;
    expiry.placeholder = copy.expiryPlaceholder;
  }
  if (securityCode) {
    securityCode.required = false;
    securityCode.disabled = copy.isCash;
    securityCode.type = copy.securityType;
    securityCode.inputMode = copy.securityInputMode;
    securityCode.placeholder = copy.securityPlaceholder;
  }
  if (assurance) assurance.innerHTML = `<i data-lucide="lock-keyhole"></i> ${escapeHtml(copy.assurance)}`;
  if (support) support.innerHTML = `<i data-lucide="badge-check"></i> ${escapeHtml(copy.support)}`;
  if (nameLabel) nameLabel.textContent = copy.nameLabel;
  if (numberLabel) numberLabel.textContent = copy.numberLabel;
  if (expiryLabel) expiryLabel.textContent = copy.expiryLabel;
  if (securityLabel) securityLabel.textContent = copy.securityLabel;
  refreshIcons();
}

function syncSettingsPaymentFields(type) {
  const copy = paymentProfile(type);
  const fields = $("#settingsPaymentFields");
  const intro = $("#settingsPaymentIntro");
  const name = $("#payName");
  const number = $("#payNumber");
  const expiry = $("#payExpiry");
  const security = $("#paySecurity");

  if (fields) fields.classList.toggle("hidden", copy.isCash);
  if (intro) intro.textContent = copy.intro;
  $("#settingsPayNameLabel").textContent = copy.nameLabel;
  $("#settingsPayNumberLabel").textContent = copy.numberLabel;
  $("#settingsPayExpiryLabel").textContent = copy.expiryLabel;
  $("#settingsPaySecurityLabel").textContent = copy.securityLabel;

  name.placeholder = copy.namePlaceholder;
  number.placeholder = copy.numberPlaceholder;
  number.inputMode = copy.numberInputMode;
  expiry.placeholder = copy.expiryPlaceholder;
  security.type = copy.securityType;
  security.inputMode = copy.securityInputMode;
  security.placeholder = copy.securityPlaceholder;
  name.disabled = copy.isCash;
  number.disabled = copy.isCash;
  expiry.disabled = copy.isCash;
  security.disabled = copy.isCash;
  name.required = !copy.isCash;
  number.required = !copy.isCash;
  refreshIcons();
}

function openCheckoutDrawer() {
  $(selectors.checkoutDrawer).classList.add("open");
  $(selectors.checkoutDrawer).setAttribute("aria-hidden", "false");
}

function renderCheckoutShell(title = "Buy Now") {
  $(selectors.checkoutContent).innerHTML = `
    <div class="checkout-hero">
      <p class="eyebrow">Areej Vogue Checkout</p>
      <h2>${escapeHtml(title)}</h2>
      <div class="checkout-steps">
        <span class="active">1. Confirm details</span>
        <span class="active">2. Add payment</span>
        <span>3. Place order</span>
      </div>
    </div>
    <div class="checkout-full-layout">
      <section class="checkout-main-card">
        <div class="empty-state">
          <i data-lucide="loader-circle"></i>
          <span>Preparing your checkout details</span>
        </div>
      </section>
      <aside class="checkout-summary-panel">
        <div class="checkout-side-placeholder">
          <i data-lucide="shield-check"></i>
          <strong>Secure checkout</strong>
          <span>Your order summary will appear here.</span>
        </div>
      </aside>
    </div>
  `;
  refreshIcons();
}

function renderProducts() {
  $(selectors.recommendationGrid).innerHTML = state.recommendations.length
    ? state.recommendations.map((product) => productCard(product, "recommendation")).join("")
    : emptyState("No recommendations yet");

  $(selectors.catalogGrid).innerHTML = state.products.length
    ? state.products.map((product) => productCard(product, "catalog")).join("")
    : emptyState("No catalog matches");

  $(selectors.wishlistFullGrid).innerHTML = state.wishlist.length
    ? state.wishlist.map((product) => productCard(product, "wishlist")).join("")
    : emptyState("No saved pieces yet");
  $(selectors.wishlistCount).textContent = `${state.wishlist.length} saved ${state.wishlist.length === 1 ? "piece" : "pieces"}`;

  $(selectors.trendingGrid).innerHTML = state.trending.length
    ? state.trending.map(miniCard).join("")
    : emptyState("No trending pieces yet");

  $(selectors.recentGrid).innerHTML = state.recent.length
    ? state.recent.map(miniCard).join("")
    : emptyState("No recent views yet");

  refreshIcons();
}

function renderCart() {
  const { items, summary } = state.cart;
  $(selectors.cartCount).textContent = summary.count || 0;
  $(selectors.cartSubtotal).textContent = money(summary.subtotal);
  $(selectors.cartDelivery).textContent = summary.delivery_charge ? money(summary.delivery_charge) : "Free";
  $(selectors.cartTotal).textContent = money(summary.total);
  $(selectors.cartList).innerHTML = items.length
    ? items
        .map(
          (item) => `
            <article class="cart-item" data-product-id="${escapeHtml(item.id)}">
              <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">
              <div>
                <strong>${escapeHtml(item.name)}</strong>
                <span>${escapeHtml(item.brand)} / ${money(item.price)}</span>
                <div class="cart-controls">
                  <button class="icon-button" data-cart-delta="-1" aria-label="Decrease quantity"><i data-lucide="minus"></i></button>
                  <span>${item.quantity}</span>
                  <button class="icon-button" data-cart-delta="1" aria-label="Increase quantity"><i data-lucide="plus"></i></button>
                  <button class="ghost-button" data-remove-cart="${escapeHtml(item.id)}"><i data-lucide="trash-2"></i><span>Remove</span></button>
                </div>
              </div>
              <strong>${money(item.line_total)}</strong>
            </article>
          `
        )
        .join("")
    : emptyState("Your cart is empty");
  refreshIcons();
}

function renderOrders() {
  const visibleOrders = state.orderFilter === "all"
    ? state.orders
    : state.orders.filter((order) => order.status === state.orderFilter);
  $(selectors.ordersList).innerHTML = visibleOrders.length
    ? visibleOrders.map(orderCard).join("")
    : emptyState("No orders in this view yet");
  refreshIcons();
}

function orderCard(order) {
  const address = order.shipping_address;
  return `
    <article class="order-card">
      <div class="order-card-head">
        <div>
          <span class="metric-label">${escapeHtml(order.status)}</span>
          <h3>${escapeHtml(order.order_code)}</h3>
        </div>
        <strong>${money(order.total)}</strong>
      </div>
      <div class="order-steps">
        ${["To Ship", "Shipped", "Review"].map((step) => `<span class="${orderStepClass(order.status, step)}">${step}</span>`).join("")}
      </div>
      <p>Ships after 24 hours. Review unlocks after 7 days.</p>
      <p>Delivery to ${escapeHtml(address.address_line)}, ${escapeHtml(address.city)}, ${escapeHtml(address.country)}.</p>
      <p>${escapeHtml(order.email_notification)}</p>
      <div class="order-items">
        ${order.items
          .map(
            (item) => `
              <div class="order-item" data-product-id="${escapeHtml(item.product_id)}">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.product_name)}">
                <span>${escapeHtml(item.product_name)} x ${item.quantity}</span>
                ${order.status === "Review" ? reviewStars(item.product_id) : ""}
              </div>
            `
          )
          .join("")}
      </div>
    </article>
  `;
}

function orderStepClass(status, step) {
  const stages = ["To Ship", "Shipped", "Review"];
  return stages.indexOf(step) <= stages.indexOf(status) ? "active" : "";
}

function reviewStars(productId) {
  return `
    <div class="stars" data-rating-for="${escapeHtml(productId)}">
      ${[1, 2, 3, 4, 5]
        .map((value) => `<button data-action="rate" data-rating="${value}" aria-label="Review ${value}"><i data-lucide="star"></i></button>`)
        .join("")}
    </div>
  `;
}

function fillSettingsForms() {
  const user = state.settings.user || state.user || {};
  const address = state.settings.address || {};
  const payment = state.settings.payment || {};
  const accountSettings = state.settings.account_settings || {};

  $("#settingsName").value = user.name || address.full_name || "";
  $("#settingsEmail").value = user.email || accountSettings.notification_email || address.email || "";
  $("#settingsSize").value = accountSettings.size_preference || "Medium";
  $("#settingsLanguage").value = accountSettings.language || "English";
  $("#settingsCurrency").value = accountSettings.currency || "USD";
  $("#styleAlerts").checked = accountSettings.style_alerts !== false;
  $("#deliveryUpdates").checked = accountSettings.delivery_updates !== false;
  $("#backupEmail").value = accountSettings.backup_email || "";
  $("#privacyMode").value = accountSettings.privacy_mode || "Standard";
  $("#marketingEmails").checked = Boolean(accountSettings.marketing_emails);
  $("#smsUpdates").checked = Boolean(accountSettings.sms_updates);
  $("#fitProfile").value = accountSettings.fit_profile || "Regular fit";
  $("#styleNotes").value = accountSettings.style_notes || "";

  $("#shipName").value = address.full_name || user.name || "";
  $("#shipEmail").value = address.email || user.email || "";
  $("#shipPhone").value = address.phone || "";
  $("#shipAddress").value = address.address_line || "";
  $("#shipCity").value = address.city || "";
  $("#shipRegion").value = address.region || "";
  $("#shipCountry").value = address.country || "";
  $("#shipPostal").value = address.postal_code || "";
  $("#shipNotes").value = address.delivery_notes || "";

  $("#payName").value = payment.account_name || "";
  $("#payNumber").value = "";
  $("#payType").value = payment.payment_type || "Visa card";
  $("#payExpiry").value = payment.expiry || "";
  $("#paySecurity").value = "";
  renderSettingsPaymentMethods($("#payType").value);
  syncSettingsPaymentFields($("#payType").value);
  $("#savedPaymentNote").textContent = payment.account_number_mask
    ? `Saved ${payment.payment_type || "payment"}: ${payment.account_number_mask}`
    : "No payment option saved";
}

function collectSettings() {
  const payload = {
    profile: {
      name: $("#settingsName").value,
      email: $("#settingsEmail").value
    },
    account_settings: {
      size_preference: $("#settingsSize").value,
      notification_email: $("#settingsEmail").value,
      language: $("#settingsLanguage").value,
      currency: $("#settingsCurrency").value,
      style_alerts: $("#styleAlerts").checked,
      delivery_updates: $("#deliveryUpdates").checked,
      backup_email: $("#backupEmail").value,
      privacy_mode: $("#privacyMode").value,
      marketing_emails: $("#marketingEmails").checked,
      sms_updates: $("#smsUpdates").checked,
      fit_profile: $("#fitProfile").value,
      style_notes: $("#styleNotes").value
    }
  };
  const address = collectAddress();
  const payment = collectPayment();
  if (Object.values(address).some((value) => String(value || "").trim())) {
    payload.address = address;
  }
  if (payment.payment_type === "Cash on delivery" || payment.account_name || payment.account_number || payment.account_number_mask) {
    payload.payment = payment;
  }
  return payload;
}

function collectAddress() {
  return {
    full_name: $("#shipName").value,
    email: $("#shipEmail").value,
    phone: $("#shipPhone").value,
    address_line: $("#shipAddress").value,
    city: $("#shipCity").value,
    region: $("#shipRegion").value,
    country: $("#shipCountry").value,
    postal_code: $("#shipPostal").value,
    delivery_notes: $("#shipNotes").value
  };
}

function collectPayment() {
  const saved = state.settings.payment || {};
  const selectedType = $("#payType").value;
  const savedMask = saved.payment_type === selectedType ? saved.account_number_mask || "" : "";
  return {
    account_name: $("#payName").value,
    account_number: selectedType === "Cash on delivery" ? "" : $("#payNumber").value || savedMask,
    account_number_mask: selectedType === "Cash on delivery" ? "" : savedMask,
    payment_type: selectedType,
    expiry: $("#payExpiry").value,
    security_code: $("#paySecurity").value
  };
}

function renderCategoryTabs() {
  const categories = ["all", ...(state.metadata.categories || [])];
  $(selectors.categoryTabs).innerHTML = categories
    .map((category) => {
      const label = category === "all" ? "All" : category;
      const active = state.activeCategory === category.toLowerCase() ? "active" : "";
      return `<button class="tab ${active}" data-category="${escapeHtml(category.toLowerCase())}">${escapeHtml(label)}</button>`;
    })
    .join("");
}

async function loadProducts() {
  const params = new URLSearchParams({
    q: state.search,
    category: state.activeCategory,
    sort: state.sort,
    budget_min: state.preferences.budget_min,
    budget_max: state.preferences.budget_max
  });
  const data = await api(`/api/products?${params.toString()}`);
  state.products = data.products;
  $(selectors.catalogCount).textContent = data.products.length;
  renderProducts();
}

async function loadTrending() {
  const data = await api("/api/trending");
  state.trending = data.products;
  renderProducts();
}

async function loadRecent() {
  const data = await api("/api/recent");
  state.recent = data.products;
  renderProducts();
}

async function loadWishlist() {
  const data = await api("/api/wishlist");
  state.wishlist = data.products;
  renderProducts();
}

async function loadCart() {
  const data = await api("/api/cart");
  state.cart = data;
  renderCart();
}

async function loadOrders() {
  const data = await api("/api/orders");
  state.orders = data.orders;
  renderOrders();
}

async function loadSettings() {
  const data = await api("/api/settings");
  state.settings = data;
  fillSettingsForms();
}

let recommendationTimer = null;

function updateRecommendations() {
  clearTimeout(recommendationTimer);
  recommendationTimer = setTimeout(fetchRecommendations, 180);
}

async function fetchRecommendations() {
  setLoading($(selectors.recommendationGrid), "Styling profile");
  const data = await api("/api/recommendations", {
    method: "POST",
    body: JSON.stringify(state.preferences)
  });
  state.recommendations = data.recommendations;
  state.related = data.related;
  updatePreferenceSummary(data.analysis);
  renderProducts();
}

function setProductState(productId, patch) {
  const groups = [state.products, state.recommendations, state.related, state.trending, state.recent, state.wishlist];
  groups.flat().forEach((product) => {
    if (product.id === productId) {
      Object.assign(product, patch);
    }
  });
}

async function toggleCollection(table, productId) {
  const data = await api(`/api/toggle/${table}/${productId}`, { method: "POST" });
  const key = table === "wishlist" ? "in_wishlist" : "is_favorite";
  setProductState(productId, { [key]: data.active });
  if (table === "wishlist") {
    await loadWishlist();
    showToast(data.active ? "Saved to Wishlist" : "Removed from Wishlist");
  } else {
    showToast(data.active ? "Saved" : "Removed");
  }
  renderProducts();
}

async function addToCart(productId, quantity = 1, mode = "add") {
  const data = await api(`/api/cart/${productId}`, {
    method: "POST",
    body: JSON.stringify({ quantity, mode })
  });
  state.cart = data;
  const cartItem = data.items.find((item) => item.id === productId);
  setProductState(productId, {
    in_cart: Boolean(cartItem),
    cart_quantity: cartItem ? cartItem.quantity : 0
  });
  renderCart();
  renderProducts();
  showToast(cartItem ? "Added to cart" : "Cart updated");
}

async function removeFromCart(productId) {
  const data = await api(`/api/cart/${productId}`, { method: "DELETE" });
  state.cart = data;
  setProductState(productId, { in_cart: false, cart_quantity: 0 });
  renderCart();
  renderProducts();
  showToast("Removed from cart");
}

async function rateProduct(productId, rating) {
  await api(`/api/rate/${productId}`, {
    method: "POST",
    body: JSON.stringify({ rating })
  });
  setProductState(productId, { user_rating: rating });
  renderProducts();
  renderOrders();
  showToast("Review saved");
}

function findProduct(productId) {
  return [state.recommendations, state.products, state.trending, state.recent, state.related, state.wishlist, state.cart.items]
    .flat()
    .find((product) => product.id === productId);
}

async function openDrawer(productId) {
  const product = findProduct(productId);
  if (!product) return;
  await api(`/api/view/${productId}`, { method: "POST" });
  loadRecent();

  $(selectors.drawerContent).innerHTML = `
    <p class="eyebrow">${escapeHtml(product.collection)}</p>
    <h2>${escapeHtml(product.name)}</h2>
    <div class="drawer-meta">
      <span class="tag">${escapeHtml(product.brand)}</span>
      <span class="tag">${escapeHtml(product.category)}</span>
      <span class="tag">$${product.price}</span>
      <span class="tag">${product.rating.toFixed(1)} rated</span>
    </div>
    <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
    <p>${escapeHtml(product.description)}</p>
    ${product.match ? `<div class="confidence-bar" style="--confidence: ${product.match}%"><span></span></div><p>${escapeHtml(product.explanation)}</p>` : ""}
    <div class="product-tags">${[...product.styles, ...product.tags].map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>
    <div class="drawer-actions">
      <button class="ghost-button" data-drawer-cart="${escapeHtml(product.id)}">
        <i data-lucide="shopping-cart"></i>
        <span>${product.in_cart ? `In cart (${product.cart_quantity})` : "Add to Cart"}</span>
      </button>
      <button class="primary-button" data-buy-now="${escapeHtml(product.id)}">
        <i data-lucide="zap"></i>
        <span>Buy Now</span>
      </button>
    </div>
    <button class="primary-button" data-drawer-wishlist="${escapeHtml(product.id)}">
      <i data-lucide="heart"></i>
      <span>${product.in_wishlist ? "Saved in Wishlist" : "Save to Wishlist"}</span>
    </button>
  `;
  $(selectors.productDrawer).classList.add("open");
  $(selectors.productDrawer).setAttribute("aria-hidden", "false");
  refreshIcons();
}

function closeDrawer() {
  $(selectors.productDrawer).classList.remove("open");
  $(selectors.productDrawer).setAttribute("aria-hidden", "true");
}

async function openCheckout(source = "cart", productId = null) {
  openCheckoutDrawer();
  renderCheckoutShell(source === "buy_now" ? "Buy Now" : "Cart Checkout");
  try {
    const data = await api("/api/checkout/preview", {
      method: "POST",
      body: JSON.stringify({ source, product_id: productId })
    });
    state.checkout = { source, productId, ...data };
    renderCheckout();
  } catch (error) {
    $(selectors.checkoutContent).innerHTML = `
      <p class="eyebrow">Checkout Needs Attention</p>
      <h2>Buy Now could not start</h2>
      <div class="order-next-steps">
        <strong>${escapeHtml(error.message)}</strong>
        <span>Select a product and click Buy Now again.</span>
        <span>If this keeps showing, refresh the page once.</span>
      </div>
    `;
    refreshIcons();
    showToast(error.message);
  }
}

function closeCheckout() {
  $(selectors.checkoutDrawer).classList.remove("open");
  $(selectors.checkoutDrawer).setAttribute("aria-hidden", "true");
}

function renderCheckout() {
  const items = state.checkout.items || [];
  const summary = state.checkout.summary || {};
  const address = state.checkout.address || {};
  const payment = state.checkout.payment || {};
  const user = state.checkout.user || {};
  const savedMask = cleanValue(payment.account_number_mask);
  const needsAccountNumber = !savedMask;
  const selectedPaymentType = cleanValue(payment.payment_type) || "Visa card";
  const paymentCopy = paymentProfile(selectedPaymentType);
  $(selectors.checkoutContent).innerHTML = `
    <div class="checkout-hero">
      <p class="eyebrow">Secure Checkout</p>
      <h2>${state.checkout.source === "buy_now" ? "Buy Now Order Slide" : "Cart Checkout Order Slide"}</h2>
      <div class="checkout-steps">
        <span class="active">1. Confirm details</span>
        <span class="active">2. Add payment</span>
        <span>3. Place order</span>
      </div>
    </div>
    <div class="checkout-full-layout">
      <section class="checkout-main-card">
        <div class="checkout-items">
          ${items
            .map(
              (item) => `
                <div class="checkout-item">
                  <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">
                  <span>${escapeHtml(item.name)} x ${item.quantity}</span>
                  <strong>${money(item.line_total)}</strong>
                </div>
              `
            )
            .join("")}
        </div>
        <form class="checkout-form" id="checkoutForm">
          <h3>1. Details confirmation</h3>
          <input name="full_name" value="${escapeHtml(cleanValue(address.full_name) || cleanValue(user.name))}" placeholder="Receiver full name" required>
          <input name="email" type="email" value="${escapeHtml(cleanValue(address.email) || cleanValue(user.email))}" placeholder="Correct Gmail / email" required>
          <input name="phone" value="${escapeHtml(cleanValue(address.phone))}" placeholder="Phone number" required>
          <input name="address_line" value="${escapeHtml(cleanValue(address.address_line))}" placeholder="Street address" required>
          <div class="form-grid-2">
            <input name="city" value="${escapeHtml(cleanValue(address.city))}" placeholder="City" required>
            <input name="region" value="${escapeHtml(cleanValue(address.region))}" placeholder="State / region" required>
          </div>
          <div class="form-grid-2">
            <input name="country" value="${escapeHtml(cleanValue(address.country))}" placeholder="Country" required>
            <input name="postal_code" value="${escapeHtml(cleanValue(address.postal_code))}" placeholder="Postal code" required>
          </div>
          <textarea name="delivery_notes" placeholder="Delivery notes">${escapeHtml(cleanValue(address.delivery_notes))}</textarea>
          <div class="payment-section-head">
            <div>
              <span class="metric-label">Secure Payment</span>
              <h3>2. Payment details</h3>
            </div>
            <span><i data-lucide="shield-check"></i> Protected checkout</span>
          </div>
          <div class="payment-method-grid" id="checkoutPaymentMethods">
            ${paymentMethodButtons(selectedPaymentType, "checkout")}
          </div>
          <input type="hidden" name="payment_type" value="${escapeHtml(selectedPaymentType)}">
          <div class="payment-assurance">
            <span id="paymentPrimaryAssurance"><i data-lucide="lock-keyhole"></i> ${needsAccountNumber ? escapeHtml(paymentCopy.assurance) : `Using saved ${escapeHtml(selectedPaymentType)} ending ${escapeHtml(savedMask)}`}</span>
            <span id="paymentSupportNote"><i data-lucide="badge-check"></i> ${escapeHtml(paymentCopy.support)}</span>
          </div>
          <div class="payment-fields ${paymentCopy.isCash ? "hidden" : ""}" id="checkoutPaymentFields">
            <label>
              <span id="paymentNameLabel">${escapeHtml(paymentCopy.nameLabel)}</span>
              <input name="account_name" value="${escapeHtml(cleanValue(payment.account_name))}" placeholder="${escapeHtml(paymentCopy.namePlaceholder)}" ${paymentCopy.isCash ? "" : "required"}>
            </label>
            <label>
              <span id="paymentNumberLabel">${escapeHtml(paymentCopy.numberLabel)}</span>
              <input name="account_number" inputmode="numeric" placeholder="${savedMask ? `Saved: ${escapeHtml(savedMask)}` : escapeHtml(paymentCopy.numberPlaceholder)}" ${paymentCopy.isCash || savedMask ? "" : "required"}>
            </label>
            <div class="form-grid-2">
              <label>
                <span id="paymentExpiryLabel">${escapeHtml(paymentCopy.expiryLabel)}</span>
                <input name="expiry" value="${escapeHtml(cleanValue(payment.expiry))}" placeholder="${escapeHtml(paymentCopy.expiryPlaceholder)}">
              </label>
              <label>
                <span id="paymentSecurityLabel">${escapeHtml(paymentCopy.securityLabel)}</span>
                <input name="security_code" type="text" maxlength="32" placeholder="${escapeHtml(paymentCopy.securityPlaceholder)}">
              </label>
            </div>
          </div>
          <button class="primary-button checkout-place-order" type="submit">
            <i data-lucide="package-check"></i>
            <span>3. Place Order</span>
          </button>
        </form>
      </section>
      <aside class="checkout-summary-panel">
        <div class="order-summary inline-summary">
          <span class="metric-label">Delivery charge included</span>
          <div class="summary-row"><span>Subtotal</span><strong>${money(summary.subtotal)}</strong></div>
          <div class="summary-row"><span>Delivery charge</span><strong>${summary.delivery_charge ? money(summary.delivery_charge) : "Free"}</strong></div>
          <div class="summary-row total"><span>Total</span><strong>${money(summary.total)}</strong></div>
        </div>
      </aside>
    </div>
  `;
  $("#checkoutForm").addEventListener("submit", placeOrder);
  renderCheckoutPaymentMethods(selectedPaymentType);
  syncCheckoutPaymentFields(selectedPaymentType);
  refreshIcons();
}

async function placeOrder(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const address = {
    full_name: form.get("full_name"),
    email: form.get("email"),
    phone: form.get("phone"),
    address_line: form.get("address_line"),
    city: form.get("city"),
    region: form.get("region"),
    country: form.get("country"),
    postal_code: form.get("postal_code"),
    delivery_notes: form.get("delivery_notes")
  };
  const savedPayment = state.checkout.payment || {};
  const payment = {
    account_name: form.get("account_name"),
    account_number: form.get("account_number") || savedPayment.account_number_mask || "",
    account_number_mask: savedPayment.account_number_mask || "",
    payment_type: form.get("payment_type"),
    expiry: form.get("expiry"),
    security_code: form.get("security_code")
  };

  try {
    const data = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        source: state.checkout.source,
        product_id: state.checkout.productId,
        address,
        payment
      })
    });
    await Promise.all([loadCart(), loadProducts(), loadWishlist(), loadOrders(), loadSettings()]);
    renderOrderPlaced(data.order);
    showToast(`Order ${data.order.order_code} placed. Email notice prepared.`);
  } catch (error) {
    showToast(error.message);
  }
}

function renderOrderPlaced(order) {
  const address = order.shipping_address;
  $(selectors.checkoutContent).innerHTML = `
    <div class="checkout-hero">
      <p class="eyebrow">Order Placed</p>
      <h2>${escapeHtml(order.order_code)}</h2>
      <div class="checkout-steps">
        <span class="active">To Ship</span>
        <span class="${order.status === "Shipped" || order.status === "Review" ? "active" : ""}">Shipped</span>
        <span class="${order.status === "Review" ? "active" : ""}">Review</span>
      </div>
    </div>
    <div class="checkout-full-layout">
      <section class="checkout-main-card">
        <div class="status-preview status-preview-large">
          <span class="active">1. To Ship now</span>
          <span>2. Shipped after 24 hours</span>
          <span>3. Review after 7 days</span>
        </div>
        <div class="checkout-items">
          ${order.items
            .map(
              (item) => `
                <div class="checkout-item">
                  <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.product_name)}">
                  <span>${escapeHtml(item.product_name)} x ${item.quantity}</span>
                  <strong>${money(item.price * item.quantity)}</strong>
                </div>
              `
            )
            .join("")}
        </div>
        <p>Shipping to ${escapeHtml(address.address_line)}, ${escapeHtml(address.city)}, ${escapeHtml(address.country)}.</p>
        <p>${escapeHtml(order.email_notification)}</p>
        <button class="primary-button" data-view-orders>
          <i data-lucide="package-check"></i>
          <span>View My Orders</span>
        </button>
      </section>
      <aside class="checkout-summary-panel">
        <div class="order-summary inline-summary">
          <span class="metric-label">Order total</span>
          <div class="summary-row"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>
          <div class="summary-row"><span>Delivery charge</span><strong>${order.delivery_charge ? money(order.delivery_charge) : "Free"}</strong></div>
          <div class="summary-row total"><span>Total</span><strong>${money(order.total)}</strong></div>
        </div>
      </aside>
    </div>
  `;
  refreshIcons();
}

function buildSuggestions(query) {
  if (!query) return [];
  const lower = query.toLowerCase();
  const values = new Set();
  state.products.forEach((product) => {
    [product.name, product.brand, product.category, ...product.tags, ...product.styles, ...product.colors].forEach((value) => {
      if (value.toLowerCase().includes(lower)) values.add(value);
    });
  });
  return [...values].slice(0, 8);
}

function renderSuggestions() {
  const query = state.search.trim();
  const suggestions = buildSuggestions(query);
  const box = $(selectors.suggestions);
  box.innerHTML = suggestions
    .map((value) => `<button data-suggestion="${escapeHtml(value)}">${escapeHtml(value)}</button>`)
    .join("");
  box.classList.toggle("visible", suggestions.length > 0);
}

function updateAuthUi() {
  if (state.user) {
    $(selectors.authButton).innerHTML = `<i data-lucide="user-round-check"></i><span>${escapeHtml(state.user.name)}</span>`;
    $(selectors.logoutButton).classList.remove("hidden");
  } else {
    $(selectors.authButton).innerHTML = `<i data-lucide="user-round"></i><span>Sign in</span>`;
    $(selectors.logoutButton).classList.add("hidden");
  }
  refreshIcons();
}

function openAuthModal() {
  $(selectors.authModal).classList.remove("hidden");
  $(selectors.authEmail).focus();
}

function closeAuthModal() {
  $(selectors.authModal).classList.add("hidden");
  $(selectors.authError).textContent = "";
}

function pageFromHash() {
  const page = window.location.hash.replace("#", "");
  return pageIds.has(page) ? page : "recommendations";
}

function showPage(page = pageFromHash()) {
  const activePage = pageIds.has(page) ? page : "recommendations";
  document.querySelectorAll(".app-page").forEach((section) => {
    section.classList.toggle("active", section.dataset.page === activePage);
  });
  document.querySelectorAll(".nav-link[data-page-link]").forEach((link) => {
    link.classList.toggle("active", link.getAttribute("href") === `#${activePage}`);
  });
  closeDrawer();
  window.scrollTo({ top: 0, behavior: "smooth" });
  refreshIcons();
}

function setAuthMode(mode) {
  state.authMode = mode;
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.authMode === mode);
  });
  $(selectors.authName).classList.toggle("hidden", mode !== "signup");
  $(selectors.authPassword).autocomplete = mode === "signup" ? "new-password" : "current-password";
  $(selectors.authSubmitLabel).textContent = mode === "signup" ? "Sign up" : "Login";
  $(selectors.authError).textContent = "";
}

async function submitAuth(event) {
  event.preventDefault();
  const payload = {
    email: $(selectors.authEmail).value,
    password: $(selectors.authPassword).value
  };
  if (state.authMode === "signup") {
    payload.name = $(selectors.authName).value;
  }

  try {
    const data = await api(`/api/${state.authMode}`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.user = data.user;
    closeAuthModal();
    updateAuthUi();
    await Promise.all([loadProducts(), fetchRecommendations(), loadRecent(), loadWishlist(), loadCart(), loadOrders(), loadSettings()]);
  } catch (error) {
    $(selectors.authError).textContent = error.message;
  }
}

async function init() {
  setLoading($(selectors.recommendationGrid), "Building matches");
  const [metadata, me] = await Promise.all([api("/api/metadata"), api("/api/me")]);
  state.metadata = metadata;
  state.user = me.user;
  if (me.preferences && Object.keys(me.preferences).length) {
    state.preferences = { ...state.preferences, ...me.preferences };
  }
  renderPreferenceControls();
  renderCategoryTabs();
  updateAuthUi();
  await Promise.all([loadProducts(), loadTrending(), loadRecent(), loadWishlist(), loadCart(), loadOrders(), loadSettings(), fetchRecommendations()]);
  updatePreferenceSummary();
  showPage(pageFromHash());
  refreshIcons();
}

document.addEventListener(
  "click",
  (event) => {
    const buyButton = closestFromEvent(event, "[data-buy-now]");
    if (!buyButton) return;
    event.preventDefault();
    event.stopPropagation();
    openCheckout("buy_now", buyButton.dataset.buyNow);
  },
  true
);

document.addEventListener("click", async (event) => {
  const paymentMethod = closestFromEvent(event, "[data-payment-method]");
  if (paymentMethod) {
    event.preventDefault();
    updatePaymentMethod(paymentMethod.dataset.paymentScope, paymentMethod.dataset.paymentMethod);
    return;
  }

  const pageLink = event.target.closest("[data-page-link]");
  if (pageLink) {
    const page = pageLink.getAttribute("href").replace("#", "");
    if (!pageIds.has(page)) return;
    event.preventDefault();
    if (location.hash !== `#${page}`) {
      location.hash = `#${page}`;
    } else {
      showPage(page);
    }
    return;
  }

  const viewOrders = event.target.closest("[data-view-orders]");
  if (viewOrders) {
    closeCheckout();
    location.hash = "#orders";
    showPage("orders");
    return;
  }

  const prefButton = event.target.closest("[data-pref-key]");
  if (prefButton) {
    togglePreference(prefButton.dataset.prefKey, prefButton.dataset.prefValue);
    return;
  }

  const genderButton = event.target.closest("[data-gender]");
  if (genderButton) {
    state.preferences.gender = genderButton.dataset.gender;
    renderPreferenceControls();
    updateRecommendations();
    return;
  }

  const tab = event.target.closest("[data-category]");
  if (tab) {
    state.activeCategory = tab.dataset.category;
    renderCategoryTabs();
    await loadProducts();
    return;
  }

  const suggestion = event.target.closest("[data-suggestion]");
  if (suggestion) {
    state.search = suggestion.dataset.suggestion;
    $(selectors.searchInput).value = state.search;
    $(selectors.suggestions).classList.remove("visible");
    await loadProducts();
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (actionButton) {
    event.stopPropagation();
    const productNode = actionButton.closest("[data-product-id]");
    const productId = productNode ? productNode.dataset.productId : "";
    if (!productId) return;
    const action = actionButton.dataset.action;
    if (action === "wishlist" || action === "favorites") {
      await toggleCollection(action, productId);
    }
    if (action === "cart") {
      await addToCart(productId);
    }
    if (action === "rate") {
      await rateProduct(productId, Number(actionButton.dataset.rating));
    }
    return;
  }

  const cartDelta = event.target.closest("[data-cart-delta]");
  if (cartDelta) {
    event.stopPropagation();
    const productNode = cartDelta.closest("[data-product-id]");
    const productId = productNode ? productNode.dataset.productId : "";
    const cartItem = state.cart.items.find((item) => item.id === productId);
    const current = cartItem ? cartItem.quantity : 1;
    await addToCart(productId, current + Number(cartDelta.dataset.cartDelta), "set");
    return;
  }

  const removeCart = event.target.closest("[data-remove-cart]");
  if (removeCart) {
    event.stopPropagation();
    await removeFromCart(removeCart.dataset.removeCart);
    return;
  }

  const orderFilter = event.target.closest("[data-order-filter]");
  if (orderFilter) {
    state.orderFilter = orderFilter.dataset.orderFilter;
    document.querySelectorAll("[data-order-filter]").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.orderFilter === state.orderFilter);
    });
    renderOrders();
    return;
  }

  const productCardNode = event.target.closest("[data-product-id]");
  if (productCardNode) {
    openDrawer(productCardNode.dataset.productId);
    return;
  }

  const drawerWishlist = event.target.closest("[data-drawer-wishlist]");
  if (drawerWishlist) {
    await toggleCollection("wishlist", drawerWishlist.dataset.drawerWishlist);
    openDrawer(drawerWishlist.dataset.drawerWishlist);
  }

  const drawerCart = event.target.closest("[data-drawer-cart]");
  if (drawerCart) {
    await addToCart(drawerCart.dataset.drawerCart);
    openDrawer(drawerCart.dataset.drawerCart);
  }
});

$("#budgetMin").addEventListener("input", async (event) => {
  state.preferences.budget_min = Number(event.target.value || 0);
  updatePreferenceSummary();
  updateRecommendations();
  await loadProducts();
});

$("#budgetMax").addEventListener("input", async (event) => {
  state.preferences.budget_max = Number(event.target.value || 10000);
  updatePreferenceSummary();
  updateRecommendations();
  await loadProducts();
});

$(selectors.searchInput).addEventListener("input", async (event) => {
  state.search = event.target.value;
  renderSuggestions();
  await loadProducts();
});

$(selectors.sortSelect).addEventListener("change", async (event) => {
  state.sort = event.target.value;
  await loadProducts();
});

$("#matchButton").addEventListener("click", fetchRecommendations);
$("#refreshButton").addEventListener("click", fetchRecommendations);
$("#checkoutCartButton").addEventListener("click", () => openCheckout("cart"));
$("#saveSettingsButton").addEventListener("click", async () => {
  try {
    const data = await api("/api/settings", {
      method: "POST",
      body: JSON.stringify(collectSettings())
    });
    state.settings = data;
    state.user = data.user;
    fillSettingsForms();
    updateAuthUi();
    showToast("Settings saved");
  } catch (error) {
    showToast(error.message);
  }
});
$("#clearPrefs").addEventListener("click", async () => {
  state.preferences = {
    gender: "",
    categories: [],
    styles: [],
    colors: [],
    brands: [],
    interests: [],
    budget_min: 0,
    budget_max: 1000
  };
  renderPreferenceControls();
  updateRecommendations();
  await loadProducts();
});

$(selectors.authButton).addEventListener("click", openAuthModal);
$("#authClose").addEventListener("click", closeAuthModal);
$(selectors.authModal).addEventListener("click", (event) => {
  if (event.target === $(selectors.authModal)) closeAuthModal();
});
document.querySelectorAll(".auth-tab").forEach((tab) => {
  tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode));
});
$(selectors.authForm).addEventListener("submit", submitAuth);
$(selectors.logoutButton).addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  state.user = null;
  updateAuthUi();
  await Promise.all([loadProducts(), fetchRecommendations(), loadRecent(), loadWishlist(), loadCart(), loadOrders(), loadSettings()]);
});

$("#drawerClose").addEventListener("click", closeDrawer);
$("#checkoutClose").addEventListener("click", closeCheckout);
window.addEventListener("hashchange", () => showPage(pageFromHash()));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDrawer();
    closeCheckout();
    closeAuthModal();
  }
});

init().catch((error) => {
  console.error(error);
  $(selectors.recommendationGrid).innerHTML = emptyState("Unable to load Areej Vogue");
  refreshIcons();
});
