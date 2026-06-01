# Areej Vogue

Areej Vogue is a Flask-based AI personalized fashion recommendation system for a fashion shopping experience. Users can build a style profile, view recommended products, browse the catalog, save products to a wishlist, manage a cart, place orders, and update account settings.

The app uses a black-and-white glass UI with page-style sections. Navigation opens one main screen at a time instead of showing every section stacked on the same page.

## Features

- AI-style product recommendations based on fashion preferences
- Style profile controls for gender, category, style, color, brand, interests, and budget
- Main Matches screen with best matches, recommendation analysis, trending products, and recently viewed products
- Catalog page with product search, category filters, sorting, product details, ratings, and buy-now flow
- Wishlist page where saved products appear after clicking `Save to Wishlist`
- Cart page with quantity controls, totals, delivery charge, and checkout
- Orders page with `To Ship`, `Shipped`, and `Review` stages
- Settings page for account details, shipping address, professional payment options, privacy, notifications, and fashion preferences
- Payment forms that change based on Visa, Mastercard, Bank, Wallet, or Cash on Delivery
- Login and signup modal backed by SQLite user accounts
- Guest session support for wishlist, ratings, cart, recently viewed products, settings, and orders
- Responsive black-and-white glassmorphism interface

## App Screens

- `Matches`: Style profile, recommendations, analysis, trending products, and recently viewed products
- `All Products`: Full product catalog with filters and sorting
- `Wishlist`: Products saved with `Save to Wishlist`
- `Cart`: Shopping bag and checkout entry point
- `My Orders`: Order history and order status filters
- `Settings`: Account, shipping, payment, privacy, notifications, and fashion profile settings

Trending products are shown only inside the main `Matches` screen.

## Payment Methods

The checkout and settings payment forms update based on the selected payment method:

| Method | Required Details |
| --- | --- |
| `Visa card` | Cardholder name, card number, expiry date, and CVV |
| `Mastercard` | Cardholder name, card number, expiry date, and CVV |
| `Bank account` | Account holder name, bank account number, bank name, and branch or transfer reference |
| `Digital wallet` | Wallet holder name, wallet number or ID, wallet provider, and optional wallet PIN or reference |
| `Cash on delivery` | No card, bank, or wallet details required |

Wallet IDs can be text-based, such as a wallet username, wallet ID, or email-style reference. Saved wallet references are masked before being displayed.

## Tech Stack

- Python
- Flask
- SQLite
- HTML
- CSS
- Vanilla JavaScript
- JSON product catalog
- Lucide icons through CDN

## Project Structure

```text
.
|-- app.py
|-- requirements.txt
|-- README.md
|-- data/
|   `-- products.json
|-- templates/
|   `-- index.html
`-- static/
    |-- css/
    |   `-- styles.css
    |-- img/
    |   |-- areej-vogue-logo.jpeg
    |   `-- areej-vogue-logo.svg
    `-- js/
        `-- app.js
```

The local SQLite database is created automatically at:

```text
instance/areej_vogue.sqlite3
```

## Run Locally

### 1. Create a virtual environment

```bash
python3 -m venv .venv
source .venv/bin/activate
```

On Windows:

```bash
python -m venv .venv
.venv\Scripts\activate
```

### 2. Install dependencies

```bash
python3 -m pip install -r requirements.txt
```

### 3. Start the app

```bash
python3 app.py
```

Open:

```text
http://127.0.0.1:5000
```

When run directly, `app.py` also tries to open the local app URL in the browser.

## Configuration

The app works without extra setup for local development.

Optional environment variable:

```bash
export SECRET_KEY="your-local-secret-key"
```

If `SECRET_KEY` is not set, the app uses a local development default.

## Product Data

Products are stored in [data/products.json](data/products.json). The catalog currently includes 18 fashion items across categories such as accessories, activewear, blazers, coats, dresses, hoodies, jackets, modestwear, pants, sets, shoes, skirts, and tops.

Each product includes:

- ID, name, brand, price, category, rating, and gender
- Image URL
- Tags, colors, and styles
- Description and collection name
- Trending score

## Recommendation Logic

The recommendation system is local and rule-based. It scores each product by comparing the selected style profile against product data.

It considers:

- Gender compatibility
- Category, style, color, brand, and interest matches
- Budget fit
- Product rating
- Trending score

The recommendations API returns best matches, related products, match percentages, explanation text, average match strength, top categories, and style cloud data.

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Main app shell |
| `GET` | `/api/metadata` | Categories, styles, colors, brands, interests, and genders |
| `GET` | `/api/products` | Filtered and sorted product catalog |
| `POST` | `/api/recommendations` | Ranked product recommendations |
| `GET` | `/api/trending` | Trending products used on the Matches screen |
| `GET` | `/api/recent` | Recently viewed products |
| `POST` | `/api/view/<product_id>` | Save a recently viewed product |
| `POST` | `/api/toggle/wishlist/<product_id>` | Save or remove a wishlist product |
| `POST` | `/api/rate/<product_id>` | Save a product rating |
| `GET` | `/api/wishlist` | Wishlist products |
| `GET` | `/api/cart` | Cart items and totals |
| `POST` | `/api/cart/<product_id>` | Add or update a cart item |
| `DELETE` | `/api/cart/<product_id>` | Remove a cart item |
| `POST` | `/api/checkout/preview` | Build checkout preview data |
| `GET` | `/api/settings` | Load saved settings |
| `POST` | `/api/settings` | Save profile, address, payment, and account settings |
| `GET` | `/api/orders` | List orders |
| `POST` | `/api/orders` | Place an order |
| `POST` | `/api/signup` | Create an account |
| `POST` | `/api/register` | Create an account |
| `POST` | `/api/login` | Log in |
| `POST` | `/api/logout` | Log out |
| `GET` | `/api/me` | Current user and saved preferences |

## Data Storage

SQLite stores:

- Users
- Wishlist entries
- Ratings
- Recently viewed products
- Cart items
- Shipping addresses
- Payment options with masked card, bank, or wallet references
- Account settings
- Orders and order items

Guest users are supported through Flask sessions. When a guest signs up or logs in, guest data is merged into the user account.

## Order Flow

Orders are created with the `To Ship` status. The current display status is calculated from the order creation time:

- `To Ship`: immediately after order placement
- `Shipped`: after 24 hours
- `Review`: after 7 days

Email sending is simulated locally. The app records a notification message for the order, but it does not send real email without SMTP or Gmail API integration.

## Development Notes

- Product images use external URLs, so images need internet access.
- Lucide icons load through CDN.
- The single Flask page uses front-end hash navigation for app screens.
- To reset local data, stop the server and delete `instance/areej_vogue.sqlite3`.
- Do not commit local database files, cache folders, or virtual environment folders.
