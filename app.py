import json
import os
import sqlite3
import webbrowser
from collections import Counter
from datetime import datetime, timedelta
from threading import Timer

from flask import Flask, g, jsonify, render_template, request, session
from werkzeug.security import check_password_hash, generate_password_hash


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(BASE_DIR, "data", "products.json")
DB_FILE = os.path.join(BASE_DIR, "instance", "areej_vogue.sqlite3")

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "areej-vogue-local-dev-key")
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0
ASSET_VERSION = "20260601-bank-wallet-payment-fields"


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_FILE)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    os.makedirs(os.path.dirname(DB_FILE), exist_ok=True)
    with sqlite3.connect(DB_FILE) as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS wishlist (
                user_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(user_id, product_id)
            );

            CREATE TABLE IF NOT EXISTS favorites (
                user_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(user_id, product_id)
            );

            CREATE TABLE IF NOT EXISTS ratings (
                user_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                rating INTEGER NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(user_id, product_id)
            );

            CREATE TABLE IF NOT EXISTS recently_viewed (
                user_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                viewed_at TEXT NOT NULL,
                UNIQUE(user_id, product_id)
            );

            CREATE TABLE IF NOT EXISTS cart_items (
                user_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                quantity INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL,
                UNIQUE(user_id, product_id)
            );

            CREATE TABLE IF NOT EXISTS shipping_addresses (
                user_id INTEGER PRIMARY KEY,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                address_line TEXT NOT NULL,
                city TEXT NOT NULL,
                region TEXT NOT NULL,
                country TEXT NOT NULL,
                postal_code TEXT NOT NULL,
                delivery_notes TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS payment_options (
                user_id INTEGER PRIMARY KEY,
                account_name TEXT NOT NULL,
                account_number_mask TEXT NOT NULL,
                payment_type TEXT NOT NULL,
                expiry TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS account_settings (
                user_id INTEGER PRIMARY KEY,
                size_preference TEXT,
                notification_email TEXT,
                style_alerts INTEGER NOT NULL DEFAULT 1,
                delivery_updates INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_code TEXT NOT NULL UNIQUE,
                user_id INTEGER,
                customer_name TEXT NOT NULL,
                customer_email TEXT NOT NULL,
                shipping_address TEXT NOT NULL,
                payment_details TEXT NOT NULL,
                subtotal REAL NOT NULL,
                delivery_charge REAL NOT NULL,
                total REAL NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                email_notification TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                product_name TEXT NOT NULL,
                brand TEXT NOT NULL,
                price REAL NOT NULL,
                quantity INTEGER NOT NULL,
                image TEXT NOT NULL
            );
            """
        )
        existing_columns = {
            row[1]
            for row in db.execute("PRAGMA table_info(account_settings)").fetchall()
        }
        account_setting_columns = {
            "language": "TEXT",
            "currency": "TEXT",
            "backup_email": "TEXT",
            "privacy_mode": "TEXT",
            "marketing_emails": "INTEGER NOT NULL DEFAULT 0",
            "sms_updates": "INTEGER NOT NULL DEFAULT 0",
            "fit_profile": "TEXT",
            "style_notes": "TEXT",
        }
        for column, definition in account_setting_columns.items():
            if column not in existing_columns:
                db.execute(f"ALTER TABLE account_settings ADD COLUMN {column} {definition}")


def load_products():
    with open(DATA_FILE, "r", encoding="utf-8") as handle:
        return json.load(handle)


def now_iso():
    return datetime.utcnow().replace(microsecond=0).isoformat()


def parse_iso(value):
    return datetime.fromisoformat(value)


def current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    row = get_db().execute(
        "SELECT id, name, email, created_at FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    return dict(row) if row else None


def session_set(name):
    return set(session.get(name, []))


def save_session_set(name, values):
    session[name] = sorted(values)
    session.modified = True


def user_product_ids(table):
    user_id = session.get("user_id")
    if not user_id:
        return session_set(table)
    rows = get_db().execute(
        f"SELECT product_id FROM {table} WHERE user_id = ?", (user_id,)
    ).fetchall()
    return {row["product_id"] for row in rows}


def user_ratings():
    user_id = session.get("user_id")
    if not user_id:
        return session.get("ratings", {})
    rows = get_db().execute(
        "SELECT product_id, rating FROM ratings WHERE user_id = ?", (user_id,)
    ).fetchall()
    return {row["product_id"]: row["rating"] for row in rows}


def user_cart_quantities():
    user_id = session.get("user_id")
    if not user_id:
        return {product_id: int(quantity) for product_id, quantity in session.get("cart", {}).items()}
    rows = get_db().execute(
        "SELECT product_id, quantity FROM cart_items WHERE user_id = ?", (user_id,)
    ).fetchall()
    return {row["product_id"]: row["quantity"] for row in rows}


def get_saved_address():
    user_id = session.get("user_id")
    if not user_id:
        return session.get("shipping_address")
    row = get_db().execute(
        """
        SELECT full_name, email, phone, address_line, city, region, country, postal_code, delivery_notes
        FROM shipping_addresses WHERE user_id = ?
        """,
        (user_id,),
    ).fetchone()
    return dict(row) if row else None


def get_saved_payment():
    user_id = session.get("user_id")
    if not user_id:
        return session.get("payment_option")
    row = get_db().execute(
        "SELECT account_name, account_number_mask, payment_type, expiry FROM payment_options WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    return dict(row) if row else None


def get_account_settings():
    user_id = session.get("user_id")
    if not user_id:
        return session.get(
            "account_settings",
            {
                "size_preference": "Medium",
                "notification_email": "",
                "language": "English",
                "currency": "USD",
                "backup_email": "",
                "privacy_mode": "Standard",
                "style_alerts": True,
                "delivery_updates": True,
                "marketing_emails": False,
                "sms_updates": False,
                "fit_profile": "Regular fit",
                "style_notes": "",
            },
        )
    row = get_db().execute(
        """
        SELECT size_preference, notification_email, language, currency, backup_email,
               privacy_mode, style_alerts, delivery_updates, marketing_emails,
               sms_updates, fit_profile, style_notes
        FROM account_settings WHERE user_id = ?
        """,
        (user_id,),
    ).fetchone()
    if not row:
        user = current_user()
        return {
            "size_preference": "Medium",
            "notification_email": user["email"] if user else "",
            "language": "English",
            "currency": "USD",
            "backup_email": "",
            "privacy_mode": "Standard",
            "style_alerts": True,
            "delivery_updates": True,
            "marketing_emails": False,
            "sms_updates": False,
            "fit_profile": "Regular fit",
            "style_notes": "",
        }
    settings = dict(row)
    settings["style_alerts"] = bool(settings["style_alerts"])
    settings["delivery_updates"] = bool(settings["delivery_updates"])
    settings["marketing_emails"] = bool(settings["marketing_emails"])
    settings["sms_updates"] = bool(settings["sms_updates"])
    return settings


def mask_account_number(value):
    digits = "".join(character for character in str(value) if character.isdigit())
    if len(digits) < 4:
        return "****"
    return f"**** **** **** {digits[-4:]}"


def mask_wallet_reference(value):
    reference = "".join(str(value or "").split())
    if len(reference) < 4:
        return "****"
    if "@" in reference:
        name, domain = reference.split("@", 1)
        if not name or not domain:
            return "****"
        return f"{name[:2]}***@{domain}"
    return f"Wallet ***{reference[-4:]}"


def product_items_from_cart(cart_map):
    items = []
    for product_id, quantity in cart_map.items():
        product = product_by_id(product_id)
        if product and quantity > 0:
            item = dict(product)
            item["quantity"] = int(quantity)
            item["line_total"] = round(product["price"] * int(quantity), 2)
            items.append(item)
    return items


def cart_summary(items):
    subtotal = round(sum(item["line_total"] for item in items), 2)
    delivery_charge = calculate_delivery_charge(subtotal)
    return {
        "subtotal": subtotal,
        "delivery_charge": delivery_charge,
        "total": round(subtotal + delivery_charge, 2),
        "count": sum(item["quantity"] for item in items),
    }


def calculate_delivery_charge(subtotal):
    if subtotal <= 0:
        return 0
    if subtotal >= 250:
        return 0
    return 12


def order_status(created_at):
    elapsed = datetime.utcnow() - parse_iso(created_at)
    if elapsed >= timedelta(days=7):
        return "Review"
    if elapsed >= timedelta(hours=24):
        return "Shipped"
    return "To Ship"


def order_timeline(created_at):
    created = parse_iso(created_at)
    return {
        "ordered_at": created.isoformat(),
        "ships_at": (created + timedelta(hours=24)).isoformat(),
        "review_at": (created + timedelta(days=7)).isoformat(),
        "delivery_duration": "7 days",
    }


def simulated_email_notice(order_code, email):
    return f"Simulated Gmail notification sent to {email} for order {order_code}."


def merge_guest_state(user_id):
    db = get_db()
    for table in ("wishlist", "favorites"):
        for product_id in session.get(table, []):
            db.execute(
                f"INSERT OR IGNORE INTO {table} (user_id, product_id, created_at) VALUES (?, ?, ?)",
                (user_id, product_id, now_iso()),
            )
        session.pop(table, None)

    for product_id, rating in session.get("ratings", {}).items():
        db.execute(
            """
            INSERT INTO ratings (user_id, product_id, rating, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, product_id) DO UPDATE SET
                rating = excluded.rating,
                updated_at = excluded.updated_at
            """,
            (user_id, product_id, int(rating), now_iso()),
        )
    session.pop("ratings", None)

    for product_id in session.get("recently_viewed", []):
        db.execute(
            """
            INSERT INTO recently_viewed (user_id, product_id, viewed_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at
            """,
            (user_id, product_id, now_iso()),
        )
    session.pop("recently_viewed", None)

    for product_id, quantity in session.get("cart", {}).items():
        db.execute(
            """
            INSERT INTO cart_items (user_id, product_id, quantity, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, product_id) DO UPDATE SET
                quantity = cart_items.quantity + excluded.quantity,
                updated_at = excluded.updated_at
            """,
            (user_id, product_id, int(quantity), now_iso()),
        )
    session.pop("cart", None)

    address = session.pop("shipping_address", None)
    if address:
        save_address(user_id, address)

    payment = session.pop("payment_option", None)
    if payment:
        save_payment(user_id, payment)

    settings = session.pop("account_settings", None)
    if settings:
        save_account_settings(user_id, settings)

    db.commit()
    session.modified = True


def decorate_product(product, match=None, explanation=None):
    wishlist = user_product_ids("wishlist")
    favorites = user_product_ids("favorites")
    ratings = user_ratings()
    cart_quantities = user_cart_quantities()
    decorated = dict(product)
    decorated["in_wishlist"] = product["id"] in wishlist
    decorated["is_favorite"] = product["id"] in favorites
    decorated["in_cart"] = product["id"] in cart_quantities
    decorated["cart_quantity"] = cart_quantities.get(product["id"], 0)
    decorated["user_rating"] = ratings.get(product["id"])
    if match is not None:
        decorated["match"] = match
    if explanation is not None:
        decorated["explanation"] = explanation
    return decorated


def normalize_list(values):
    if not values:
        return []
    if isinstance(values, str):
        values = [values]
    return [str(value).strip().lower() for value in values if str(value).strip()]


def parse_budget_value(value):
    if value in (None, ""):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def budget_bounds(values):
    minimum = parse_budget_value(values.get("budget_min"))
    maximum = parse_budget_value(values.get("budget_max"))
    if minimum is not None and maximum is not None and minimum > maximum:
        minimum, maximum = maximum, minimum
    return minimum, maximum


def product_within_budget(product, minimum, maximum):
    price = float(product["price"])
    if minimum is not None and price < minimum:
        return False
    if maximum is not None and price > maximum:
        return False
    return True


def budget_similarity(price, minimum, maximum):
    if minimum is None and maximum is None:
        return None
    minimum = 0 if minimum is None else float(minimum)
    maximum = 10000 if maximum is None else float(maximum)
    if minimum <= price <= maximum:
        return 1
    distance = minimum - price if price < minimum else price - maximum
    band = max(maximum - minimum, 100)
    return max(0, 1 - (distance / band))


def score_product(product, preferences):
    categories = set(normalize_list(preferences.get("categories")))
    styles = set(normalize_list(preferences.get("styles")))
    colors = set(normalize_list(preferences.get("colors")))
    brands = set(normalize_list(preferences.get("brands")))
    interests = set(normalize_list(preferences.get("interests")))
    gender = (preferences.get("gender") or "").strip().lower()
    budget_min, budget_max = budget_bounds(preferences)

    product_category = product["category"].lower()
    product_brand = product["brand"].lower()
    product_gender = product["gender"].lower()
    product_colors = {color.lower() for color in product["colors"]}
    product_styles = {style.lower() for style in product["styles"]}
    product_tags = {tag.lower() for tag in product["tags"]}
    product_terms = product_tags | product_styles | product_colors | {product_category, product_brand}

    weighted_score = 0
    active_weight = 0
    reasons = []

    def add_component(weight, ratio, reason=None):
        nonlocal weighted_score, active_weight
        active_weight += weight
        weighted_score += weight * max(0, min(1, ratio))
        if reason:
            reasons.append(reason)

    if categories:
        category_match = product_category in categories
        add_component(18, 1 if category_match else 0, f"category: {product['category']}" if category_match else None)

    if styles:
        matched_styles = sorted(styles & product_styles)
        add_component(
            20,
            len(matched_styles) / len(styles),
            f"style: {', '.join(matched_styles)}" if matched_styles else None,
        )

    if colors:
        matched_colors = sorted(colors & product_colors)
        add_component(
            14,
            len(matched_colors) / len(colors),
            f"color: {', '.join(matched_colors)}" if matched_colors else None,
        )

    if brands:
        brand_match = product_brand in brands
        add_component(16, 1 if brand_match else 0, f"brand: {product['brand']}" if brand_match else None)

    if interests:
        matched_interests = sorted(interests & product_terms)
        add_component(
            18,
            len(matched_interests) / len(interests),
            f"interest: {', '.join(matched_interests[:3])}" if matched_interests else None,
        )

    budget_ratio = budget_similarity(product["price"], budget_min, budget_max)
    if budget_ratio is not None:
        add_component(14, budget_ratio, "budget fit" if budget_ratio >= 0.95 else None)

    if gender:
        gender_ratio = 1 if product_gender == gender else 0.72 if product_gender == "unisex" else 0
        add_component(8, gender_ratio, f"gender: {product['gender']}" if gender_ratio else None)

    if active_weight:
        base_score = weighted_score / active_weight * 100
    else:
        base_score = 58 + (product["trending_score"] * 0.22)

    quality_bonus = ((product["rating"] - 4.0) * 3.5) + (product["trending_score"] * 0.04)
    confidence = round(max(28, min(99, base_score + quality_bonus)))

    if not reasons:
        if active_weight:
            reasons.append("closest catalog fit")
        else:
            reasons.append("trending luxury pick")

    return confidence, reasons


def recommend_products(preferences, limit=None):
    budget_min, budget_max = budget_bounds(preferences)
    ranked = []
    for product in load_products():
        if not product_within_budget(product, budget_min, budget_max):
            continue
        confidence, reasons = score_product(product, preferences)
        ranked.append(
            {
                "product": product,
                "confidence": confidence,
                "reasons": reasons,
            }
        )
    ranked.sort(
        key=lambda item: (
            item["confidence"],
            item["product"]["rating"],
            item["product"]["trending_score"],
        ),
        reverse=True,
    )
    if limit:
        ranked = ranked[:limit]
    return [
        decorate_product(
            item["product"],
            match=item["confidence"],
            explanation="Matched by " + ", ".join(item["reasons"]),
        )
        for item in ranked
    ]


def build_analysis(preferences, recommendations):
    selected = []
    for key in ("categories", "styles", "colors", "brands", "interests"):
        selected.extend(normalize_list(preferences.get(key)))

    top_tags = Counter()
    top_categories = Counter()
    for product in recommendations[:6]:
        top_categories[product["category"]] += 1
        top_tags.update(tag.lower() for tag in product["tags"][:4])
        top_tags.update(style.lower() for style in product["styles"])

    average_match = round(
        sum(product.get("match", 0) for product in recommendations[:4]) / max(1, min(4, len(recommendations)))
    )

    return {
        "average_match": average_match,
        "selected_signals": len(selected),
        "top_categories": top_categories.most_common(4),
        "style_cloud": top_tags.most_common(8),
        "summary": "Preference profile is strongest in "
        + (top_categories.most_common(1)[0][0] if top_categories else "luxury essentials"),
    }


def product_by_id(product_id):
    return next((product for product in load_products() if product["id"] == product_id), None)


def filtered_products(args):
    products = load_products()
    query = (args.get("q") or "").strip().lower()
    category = (args.get("category") or "all").strip().lower()
    style = (args.get("style") or "").strip().lower()
    brand = (args.get("brand") or "").strip().lower()
    sort = (args.get("sort") or "recommended").strip().lower()
    budget_min, budget_max = budget_bounds(args)

    def matches(product):
        text = " ".join(
            [
                product["name"],
                product["brand"],
                product["category"],
                product["description"],
                " ".join(product["tags"]),
                " ".join(product["styles"]),
                " ".join(product["colors"]),
            ]
        ).lower()
        if query and query not in text:
            return False
        if category != "all" and product["category"].lower() != category:
            return False
        if style and style not in [value.lower() for value in product["styles"]]:
            return False
        if brand and product["brand"].lower() != brand:
            return False
        if not product_within_budget(product, budget_min, budget_max):
            return False
        return True

    products = [product for product in products if matches(product)]
    if sort == "price-low":
        products.sort(key=lambda product: product["price"])
    elif sort == "price-high":
        products.sort(key=lambda product: product["price"], reverse=True)
    elif sort == "rating":
        products.sort(key=lambda product: product["rating"], reverse=True)
    else:
        products.sort(key=lambda product: (product["trending_score"], product["rating"]), reverse=True)
    return [decorate_product(product) for product in products]


def save_address(user_id, address):
    clean = {
        "full_name": (address.get("full_name") or "").strip(),
        "email": (address.get("email") or "").strip().lower(),
        "phone": (address.get("phone") or "").strip(),
        "address_line": (address.get("address_line") or "").strip(),
        "city": (address.get("city") or "").strip(),
        "region": (address.get("region") or "").strip(),
        "country": (address.get("country") or "").strip(),
        "postal_code": (address.get("postal_code") or "").strip(),
        "delivery_notes": (address.get("delivery_notes") or "").strip(),
    }
    required = [clean[key] for key in ("full_name", "email", "phone", "address_line", "city", "region", "country", "postal_code")]
    if not all(required):
        raise ValueError("Complete the shipping address before placing the order.")

    if not user_id:
        session["shipping_address"] = clean
        session.modified = True
        return clean

    get_db().execute(
        """
        INSERT INTO shipping_addresses
            (user_id, full_name, email, phone, address_line, city, region, country, postal_code, delivery_notes, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            full_name = excluded.full_name,
            email = excluded.email,
            phone = excluded.phone,
            address_line = excluded.address_line,
            city = excluded.city,
            region = excluded.region,
            country = excluded.country,
            postal_code = excluded.postal_code,
            delivery_notes = excluded.delivery_notes,
            updated_at = excluded.updated_at
        """,
        (
            user_id,
            clean["full_name"],
            clean["email"],
            clean["phone"],
            clean["address_line"],
            clean["city"],
            clean["region"],
            clean["country"],
            clean["postal_code"],
            clean["delivery_notes"],
            now_iso(),
        ),
    )
    get_db().commit()
    return clean


def save_payment(user_id, payment):
    account_number = payment.get("account_number") or payment.get("account_number_mask") or ""
    payment_type = (payment.get("payment_type") or "Visa card").strip()
    clean = {
        "account_name": (payment.get("account_name") or "").strip(),
        "account_number_mask": mask_wallet_reference(account_number)
        if payment_type == "Digital wallet"
        else mask_account_number(account_number),
        "payment_type": payment_type,
        "expiry": (payment.get("expiry") or "").strip(),
    }
    if clean["payment_type"] == "Cash on delivery":
        clean["account_name"] = clean["account_name"] or "Cash on delivery"
        clean["account_number_mask"] = "Pay on delivery"
    elif not clean["account_name"] or clean["account_number_mask"] == "****":
        raise ValueError("Add an account holder name and valid card or account number.")

    if not user_id:
        session["payment_option"] = clean
        session.modified = True
        return clean

    get_db().execute(
        """
        INSERT INTO payment_options
            (user_id, account_name, account_number_mask, payment_type, expiry, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            account_name = excluded.account_name,
            account_number_mask = excluded.account_number_mask,
            payment_type = excluded.payment_type,
            expiry = excluded.expiry,
            updated_at = excluded.updated_at
        """,
        (
            user_id,
            clean["account_name"],
            clean["account_number_mask"],
            clean["payment_type"],
            clean["expiry"],
            now_iso(),
        ),
    )
    get_db().commit()
    return clean


def save_account_settings(user_id, settings):
    clean = {
        "size_preference": (settings.get("size_preference") or "Medium").strip(),
        "notification_email": (settings.get("notification_email") or "").strip().lower(),
        "language": (settings.get("language") or "English").strip(),
        "currency": (settings.get("currency") or "USD").strip(),
        "backup_email": (settings.get("backup_email") or "").strip().lower(),
        "privacy_mode": (settings.get("privacy_mode") or "Standard").strip(),
        "style_alerts": bool(settings.get("style_alerts", True)),
        "delivery_updates": bool(settings.get("delivery_updates", True)),
        "marketing_emails": bool(settings.get("marketing_emails", False)),
        "sms_updates": bool(settings.get("sms_updates", False)),
        "fit_profile": (settings.get("fit_profile") or "Regular fit").strip(),
        "style_notes": (settings.get("style_notes") or "").strip(),
    }
    if not user_id:
        session["account_settings"] = clean
        session.modified = True
        return clean

    get_db().execute(
        """
        INSERT INTO account_settings
            (user_id, size_preference, notification_email, language, currency, backup_email,
             privacy_mode, style_alerts, delivery_updates, marketing_emails, sms_updates,
             fit_profile, style_notes, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            size_preference = excluded.size_preference,
            notification_email = excluded.notification_email,
            language = excluded.language,
            currency = excluded.currency,
            backup_email = excluded.backup_email,
            privacy_mode = excluded.privacy_mode,
            style_alerts = excluded.style_alerts,
            delivery_updates = excluded.delivery_updates,
            marketing_emails = excluded.marketing_emails,
            sms_updates = excluded.sms_updates,
            fit_profile = excluded.fit_profile,
            style_notes = excluded.style_notes,
            updated_at = excluded.updated_at
        """,
        (
            user_id,
            clean["size_preference"],
            clean["notification_email"],
            clean["language"],
            clean["currency"],
            clean["backup_email"],
            clean["privacy_mode"],
            1 if clean["style_alerts"] else 0,
            1 if clean["delivery_updates"] else 0,
            1 if clean["marketing_emails"] else 0,
            1 if clean["sms_updates"] else 0,
            clean["fit_profile"],
            clean["style_notes"],
            now_iso(),
        ),
    )
    get_db().commit()
    return clean


def set_cart_quantity(product_id, quantity, mode="set"):
    if not product_by_id(product_id):
        raise ValueError("Product not found.")
    quantity = max(0, min(20, int(quantity)))
    user_id = session.get("user_id")
    if user_id:
        db = get_db()
        if mode == "add":
            row = db.execute(
                "SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?",
                (user_id, product_id),
            ).fetchone()
            quantity = min(20, quantity + (row["quantity"] if row else 0))
        if quantity <= 0:
            db.execute("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?", (user_id, product_id))
        else:
            db.execute(
                """
                INSERT INTO cart_items (user_id, product_id, quantity, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, product_id) DO UPDATE SET
                    quantity = excluded.quantity,
                    updated_at = excluded.updated_at
                """,
                (user_id, product_id, quantity, now_iso()),
            )
        db.commit()
    else:
        cart = {key: int(value) for key, value in session.get("cart", {}).items()}
        if mode == "add":
            quantity = min(20, quantity + cart.get(product_id, 0))
        if quantity <= 0:
            cart.pop(product_id, None)
        else:
            cart[product_id] = quantity
        session["cart"] = cart
        session.modified = True


def clear_cart(product_ids=None):
    user_id = session.get("user_id")
    if user_id:
        if product_ids:
            placeholders = ",".join("?" for _ in product_ids)
            get_db().execute(
                f"DELETE FROM cart_items WHERE user_id = ? AND product_id IN ({placeholders})",
                (user_id, *product_ids),
            )
        else:
            get_db().execute("DELETE FROM cart_items WHERE user_id = ?", (user_id,))
        get_db().commit()
        return

    if product_ids:
        cart = session.get("cart", {})
        for product_id in product_ids:
            cart.pop(product_id, None)
        session["cart"] = cart
    else:
        session["cart"] = {}
    session.modified = True


def checkout_items(source, product_id=None):
    if source == "buy_now":
        product = product_by_id(product_id)
        if not product:
            raise ValueError("Product not found.")
        item = dict(product)
        item["quantity"] = 1
        item["line_total"] = product["price"]
        return [item]
    return product_items_from_cart(user_cart_quantities())


def order_response(row):
    current_status = order_status(row["created_at"])
    if current_status != row["status"]:
        get_db().execute("UPDATE orders SET status = ? WHERE id = ?", (current_status, row["id"]))
        get_db().commit()

    item_rows = get_db().execute(
        "SELECT product_id, product_name, brand, price, quantity, image FROM order_items WHERE order_id = ?",
        (row["id"],),
    ).fetchall()
    return {
        "id": row["id"],
        "order_code": row["order_code"],
        "customer_name": row["customer_name"],
        "customer_email": row["customer_email"],
        "shipping_address": json.loads(row["shipping_address"]),
        "payment_details": json.loads(row["payment_details"]),
        "subtotal": row["subtotal"],
        "delivery_charge": row["delivery_charge"],
        "total": row["total"],
        "status": current_status,
        "created_at": row["created_at"],
        "timeline": order_timeline(row["created_at"]),
        "email_notification": row["email_notification"],
        "items": [dict(item) for item in item_rows],
    }


@app.route("/")
def index():
    return render_template("index.html", asset_version=ASSET_VERSION)


@app.route("/api/metadata")
def metadata():
    products = load_products()
    return jsonify(
        {
            "categories": sorted({product["category"] for product in products}),
            "styles": sorted({style for product in products for style in product["styles"]}),
            "colors": sorted({color for product in products for color in product["colors"]}),
            "brands": sorted({product["brand"] for product in products}),
            "interests": sorted({tag for product in products for tag in product["tags"]}),
            "genders": ["Women", "Men", "Unisex"],
        }
    )


@app.route("/api/products")
def products():
    return jsonify({"products": filtered_products(request.args)})


@app.route("/api/recommendations", methods=["POST"])
def recommendations():
    preferences = request.get_json(silent=True) or {}
    session["preferences"] = preferences
    ranked = recommend_products(preferences)
    return jsonify(
        {
            "recommendations": ranked[:8],
            "related": ranked[8:12],
            "analysis": build_analysis(preferences, ranked),
            "preference_summary": preferences,
        }
    )


@app.route("/api/trending")
def trending():
    products = sorted(load_products(), key=lambda product: product["trending_score"], reverse=True)
    return jsonify({"products": [decorate_product(product) for product in products[:6]]})


@app.route("/api/recent")
def recent():
    ids = []
    user_id = session.get("user_id")
    if user_id:
        rows = get_db().execute(
            "SELECT product_id FROM recently_viewed WHERE user_id = ? ORDER BY viewed_at DESC LIMIT 6",
            (user_id,),
        ).fetchall()
        ids = [row["product_id"] for row in rows]
    else:
        ids = list(reversed(session.get("recently_viewed", [])))[:6]

    products = [decorate_product(product_by_id(product_id)) for product_id in ids if product_by_id(product_id)]
    return jsonify({"products": products})


@app.route("/api/view/<product_id>", methods=["POST"])
def view_product(product_id):
    if not product_by_id(product_id):
        return jsonify({"error": "Product not found"}), 404
    user_id = session.get("user_id")
    if user_id:
        db = get_db()
        db.execute(
            """
            INSERT INTO recently_viewed (user_id, product_id, viewed_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id, product_id) DO UPDATE SET viewed_at = excluded.viewed_at
            """,
            (user_id, product_id, now_iso()),
        )
        db.commit()
    else:
        recent_ids = session.get("recently_viewed", [])
        recent_ids = [product_id] + [value for value in recent_ids if value != product_id]
        session["recently_viewed"] = recent_ids[:8]
        session.modified = True
    return jsonify({"ok": True})


@app.route("/api/toggle/<table>/<product_id>", methods=["POST"])
def toggle_product(table, product_id):
    if table not in {"wishlist", "favorites"}:
        return jsonify({"error": "Unsupported collection"}), 400
    if not product_by_id(product_id):
        return jsonify({"error": "Product not found"}), 404

    user_id = session.get("user_id")
    if user_id:
        db = get_db()
        existing = db.execute(
            f"SELECT 1 FROM {table} WHERE user_id = ? AND product_id = ?",
            (user_id, product_id),
        ).fetchone()
        if existing:
            db.execute(f"DELETE FROM {table} WHERE user_id = ? AND product_id = ?", (user_id, product_id))
            active = False
        else:
            db.execute(
                f"INSERT INTO {table} (user_id, product_id, created_at) VALUES (?, ?, ?)",
                (user_id, product_id, now_iso()),
            )
            active = True
        db.commit()
    else:
        values = session_set(table)
        if product_id in values:
            values.remove(product_id)
            active = False
        else:
            values.add(product_id)
            active = True
        save_session_set(table, values)

    return jsonify({"active": active})


@app.route("/api/rate/<product_id>", methods=["POST"])
def rate_product(product_id):
    if not product_by_id(product_id):
        return jsonify({"error": "Product not found"}), 404
    rating = int((request.get_json(silent=True) or {}).get("rating", 0))
    if rating < 1 or rating > 5:
        return jsonify({"error": "Rating must be between 1 and 5"}), 400

    user_id = session.get("user_id")
    if user_id:
        db = get_db()
        db.execute(
            """
            INSERT INTO ratings (user_id, product_id, rating, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, product_id) DO UPDATE SET
                rating = excluded.rating,
                updated_at = excluded.updated_at
            """,
            (user_id, product_id, rating, now_iso()),
        )
        db.commit()
    else:
        ratings = session.get("ratings", {})
        ratings[product_id] = rating
        session["ratings"] = ratings
        session.modified = True
    return jsonify({"rating": rating})


@app.route("/api/wishlist")
def wishlist_products():
    ids = user_product_ids("wishlist")
    products = [decorate_product(product) for product in load_products() if product["id"] in ids]
    return jsonify({"products": products})


@app.route("/api/cart", methods=["GET"])
def cart():
    items = product_items_from_cart(user_cart_quantities())
    return jsonify({"items": items, "summary": cart_summary(items)})


@app.route("/api/cart/<product_id>", methods=["POST", "DELETE"])
def update_cart(product_id):
    try:
        if request.method == "DELETE":
            set_cart_quantity(product_id, 0)
        else:
            payload = request.get_json(silent=True) or {}
            set_cart_quantity(
                product_id,
                int(payload.get("quantity", 1)),
                payload.get("mode", "add"),
            )
    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    items = product_items_from_cart(user_cart_quantities())
    return jsonify({"items": items, "summary": cart_summary(items)})


@app.route("/api/checkout/preview", methods=["POST"])
def checkout_preview():
    payload = request.get_json(silent=True) or {}
    try:
        items = checkout_items(payload.get("source", "cart"), payload.get("product_id"))
    except ValueError as error:
        return jsonify({"error": str(error)}), 400
    if not items:
        return jsonify({"error": "Your cart is empty."}), 400

    return jsonify(
        {
            "items": items,
            "summary": cart_summary(items),
            "address": get_saved_address() or {},
            "payment": get_saved_payment() or {},
            "settings": get_account_settings(),
            "user": current_user() or {},
        }
    )


@app.route("/api/settings", methods=["GET", "POST"])
def settings():
    user_id = session.get("user_id")
    if request.method == "POST":
        payload = request.get_json(silent=True) or {}
        profile = payload.get("profile") or {}

        if user_id and profile:
            name = (profile.get("name") or "").strip()
            email = (profile.get("email") or "").strip().lower()
            if name and email:
                try:
                    get_db().execute(
                        "UPDATE users SET name = ?, email = ? WHERE id = ?",
                        (name, email, user_id),
                    )
                    get_db().commit()
                except sqlite3.IntegrityError:
                    return jsonify({"error": "That email is already used by another account."}), 409

        try:
            if payload.get("address"):
                save_address(user_id, payload["address"])
            if payload.get("payment"):
                save_payment(user_id, payload["payment"])
            if payload.get("account_settings"):
                save_account_settings(user_id, payload["account_settings"])
        except ValueError as error:
            return jsonify({"error": str(error)}), 400

    user = current_user()
    return jsonify(
        {
            "user": user,
            "address": get_saved_address() or {},
            "payment": get_saved_payment() or {},
            "account_settings": get_account_settings(),
        }
    )


@app.route("/api/orders", methods=["GET", "POST"])
def orders():
    user_id = session.get("user_id")
    if request.method == "POST":
        payload = request.get_json(silent=True) or {}
        try:
            items = checkout_items(payload.get("source", "cart"), payload.get("product_id"))
        except ValueError as error:
            return jsonify({"error": str(error)}), 400
        if not items:
            return jsonify({"error": "Your cart is empty."}), 400

        try:
            address = save_address(user_id, payload.get("address") or get_saved_address() or {})
            payment = save_payment(user_id, payload.get("payment") or get_saved_payment() or {})
        except ValueError as error:
            return jsonify({"error": str(error)}), 400

        summary = cart_summary(items)
        customer_email = address["email"]
        customer_name = address["full_name"]
        order_code = datetime.utcnow().strftime("AV%y%m%d%H%M%S%f")
        email_notice = simulated_email_notice(order_code, customer_email)
        public_payment = {
            "account_name": payment["account_name"],
            "account_number_mask": payment["account_number_mask"],
            "payment_type": payment["payment_type"],
            "expiry": payment.get("expiry", ""),
        }

        db = get_db()
        cursor = db.execute(
            """
            INSERT INTO orders
                (order_code, user_id, customer_name, customer_email, shipping_address, payment_details,
                 subtotal, delivery_charge, total, status, created_at, email_notification)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order_code,
                user_id,
                customer_name,
                customer_email,
                json.dumps(address),
                json.dumps(public_payment),
                summary["subtotal"],
                summary["delivery_charge"],
                summary["total"],
                "To Ship",
                now_iso(),
                email_notice,
            ),
        )
        order_id = cursor.lastrowid
        for item in items:
            db.execute(
                """
                INSERT INTO order_items
                    (order_id, product_id, product_name, brand, price, quantity, image)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    order_id,
                    item["id"],
                    item["name"],
                    item["brand"],
                    item["price"],
                    item["quantity"],
                    item["image"],
                ),
            )
        db.commit()

        if not user_id:
            guest_orders = session.get("guest_order_ids", [])
            session["guest_order_ids"] = [order_id, *guest_orders]
            session.modified = True

        if payload.get("source", "cart") == "cart":
            clear_cart([item["id"] for item in items])

        print(email_notice)
        row = get_db().execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        return jsonify({"order": order_response(row), "message": email_notice})

    if user_id:
        rows = get_db().execute(
            "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,),
        ).fetchall()
    else:
        order_ids = session.get("guest_order_ids", [])
        if not order_ids:
            rows = []
        else:
            placeholders = ",".join("?" for _ in order_ids)
            rows = get_db().execute(
                f"SELECT * FROM orders WHERE id IN ({placeholders}) ORDER BY created_at DESC",
                order_ids,
            ).fetchall()
    return jsonify({"orders": [order_response(row) for row in rows]})


@app.route("/api/signup", methods=["POST"])
@app.route("/api/register", methods=["POST"])
def signup():
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    if not name or not email or len(password) < 6:
        return jsonify({"error": "Use a name, email, and password with 6+ characters."}), 400

    try:
        db = get_db()
        cursor = db.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (name, email, generate_password_hash(password), now_iso()),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return jsonify({"error": "An account with this email already exists."}), 409

    session["user_id"] = cursor.lastrowid
    merge_guest_state(cursor.lastrowid)
    return jsonify({"user": current_user()})


@app.route("/api/login", methods=["POST"])
def login():
    payload = request.get_json(silent=True) or {}
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    row = get_db().execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401
    session["user_id"] = row["id"]
    merge_guest_state(row["id"])
    return jsonify({"user": current_user()})


@app.route("/api/logout", methods=["POST"])
def logout():
    session.pop("user_id", None)
    return jsonify({"ok": True})


@app.route("/api/me")
def me():
    return jsonify({"user": current_user(), "preferences": session.get("preferences", {})})


def open_app_screen():
    url = f"http://127.0.0.1:5000/?v={ASSET_VERSION}"
    print(f"\nOpening Areej Vogue screen: {url}\n")
    webbrowser.open(url)


if __name__ == "__main__":
    init_db()
    Timer(1.0, open_app_screen).start()
    app.run(debug=True, use_reloader=False)


init_db()
