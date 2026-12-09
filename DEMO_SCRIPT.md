# GeckoShield — Video Demo Scripts & Social Launch Kit

---

## Part 1: 3-Minute English Demo Script (Long Tail: Consumer Apps Track — $3,000 USDC)

**Target Duration:** `2:45 – 2:55` (strictly under 3 minutes)  
**Setup Before Recording:** Run `npm run start` on `http://localhost:3001` (or open deployed live URL), open a clean 1440×900 browser window with zero clutter.

### 0:00 – 0:25 | Hook & Instant 5-Second Auto-Load (`BONK`)
- **Visual:** Open `http://localhost:3001`. Show BONK immediately loaded with **`95/100 · SAFE TO SWAP`**, live price, and 3 plain-English sentences.
- **Voiceover:**
  > *"Every day on Solana, new users lose money swapping tokens with hidden freeze authorities, thin liquidity, or crazy slippage — because raw block explorers weren't built for everyday consumers. Meet **GeckoShield**: enter any Solana token and get a plain-English verdict in two seconds."*

### 0:25 – 1:15 | Live Pre-Swap Shield Check (`JUP` → `New Pool Launch`)
- **Visual:**
  1. Point to the **6-Point Safety Breakdown**: *Creator Permissions (Solana RPC)*, *Liquidity & Pool Age (CoinGecko Pools)*, *Whale Concentration (CoinGecko Top Holders)*, *Buy vs Sell Activity (300 live CoinGecko trades)*, *Real Swap Execution (Jupiter Quote)*, and *Identity & Transparency*.
  2. Hover over the **48-Hour Price Trend SVG Chart** (`CoinGecko OHLCV`).
  3. Click the **`New Pool Live #1`** instant preset button at the top to show a freshly launched token from CoinGecko's `new_pools` endpoint — watch the score drop immediately to **Caution / High Rug Risk** with plain warnings and a guarded swap toggle!
- **Voiceover:**
  > *"Under the hood, GeckoShield combines 10+ live CoinGecko Analyst API endpoints with direct Solana Mainnet RPC `getAccountInfo` checks and Jupiter v1 swap quotes. Notice how a verified token like BONK or JUP shows locked mint and freeze authorities and <0.1% slippage on $250 — while clicking a live newly launched pool immediately catches thin liquidity, unindexed holders, and high exit risk, even locking the Jupiter swap button behind an explicit confirmation check."*

### 1:15 – 1:50 | Live Search & 1-Tap Solana Actions / Blinks
- **Visual:**
  1. Type `POPCAT` into the search bar -> click the live CoinGecko match.
  2. Switch back to `BONK` or `JUP`, highlight the **Solana Blink Preview (Actions v2)** card on the right (`GET /api/actions/shield/[mint]`), click **Copy Blink URL**, and briefly show the live JSON response from `/actions.json` or `dial.to`.
- **Voiceover:**
  > *"Safety shouldn't live only inside one website. Every token report generates a live **Solana Action Blink** (`/actions.json` and `/api/actions/shield/[mint]`) with full Actions v2 headers and real Jupiter swap transactions — so users can check risk and swap safely directly on X or `dial.to`, while high-risk tokens are automatically blocked."*

### 1:50 – 2:25 | Pay With Any Token (Multi-Currency Solana Pay QR)
- **Visual:**
  1. Click **`Pay With Token`** in the top pill switcher.
  2. Switch currency to **`VND (₫)`** or **`EUR (€)`**, enter `500,000 VND`, select **`BONK`** or **`USDC`**.
  3. Highlight the **Settlement Liquidity Verified** badge and the live **Solana Pay QR Code**.
- **Voiceover:**
  > *"GeckoShield also powers everyday payments with **Pay With Any Token**. A merchant prices an item in USD, VND, EUR, GBP, or PHP, the buyer picks whatever token they hold, and GeckoShield converts live rates via CoinGecko, verifies Jupiter settlement liquidity, and outputs a scannable Solana Pay QR code."*

### 2:25 – 2:50 | Plain-English Wallet Check & Closing
- **Visual:**
  1. Click **`My Wallet`** in the top bar (already displaying Sample Active Wallet or connected Phantom wallet).
  2. Point out the **85/100 Wallet Hygiene Score**, `USDC` recognized cleanly as regulated safe asset, and click **Inspect →** on any token row to jump back to Shield Check.
  3. Scroll gently to show the **Data powered by CoinGecko API** footer.
- **Voiceover:**
  > *"Finally, **My Wallet** gives beginners a weekly plain-English digest of all SPL and Token-2022 holdings via Solana RPC and CoinGecko batch prices — zero jargon, zero API keys leaked to the client, and 100% live data. Check out GeckoShield on GitHub and try it live today!"*

---

### Ready-to-Post X (Twitter) Thread Draft (Long Tail Hackathon)
```text
Built GeckoShield for the @coingecko_api & @superteam Long Tail Hackathon 🛡️🦎

A consumer-first Solana safety companion that tells beginners in 2 seconds whether a token is SAFE TO SWAP, lets merchants accept Solana Pay in 7 local currencies, and turns every safety report into a 1-tap Solana Blink.

Powered by:
✅ 10+ live CoinGecko Analyst API endpoints (onchain pools, top holders, 300 trades, OHLCV, FX)
✅ Solana Mainnet RPC (Mint/Freeze authority + Token-2022 checks)
✅ Jupiter Quote/Swap v1 + Solana Actions v2 Blinks

Live Demo: <LIVE_URL>
GitHub: https://github.com/SQKhanh/st-geckoshield
```

---

## Part 2: Kịch Bản Video Demo Tiếng Việt <= 2 Phút (Superteam Vietnam Winter Challenge)

**Thời lượng mục tiêu:** `1:45 – 1:55` (ngắn gọn, súc tích dưới 2 phút)

### 0:00 – 0:25 | Mở đầu vấn đề & Chạy thực tế trong 5 giây
- **Hình ảnh:** Mở `GeckoShield`, hiển thị sẵn BONK `95/100 SAFE TO SWAP` với giải thích 3 gạch đầu dòng tiếng người.
- **Lời thoại:**
  > *"Xin chào cộng đồng Solana Việt Nam! Người mới tham gia Solana rất dễ mất tiền vì mua nhầm token vẫn mở quyền in thêm coin, đóng băng ví hoặc thanh khoản quá mỏng. Mình vừa xây dựng **GeckoShield** — trợ lý kiểm tra an toàn pre-swap bằng ngôn ngữ cực kỳ dễ hiểu, tích hợp trực tiếp CoinGecko Analyst API, Solana Mainnet RPC và Jupiter."*

### 0:25 – 1:05 | Chấm điểm 6 lớp & Phát hiện rủi ro Pool mới
- **Hình ảnh:** Chỉ vào 6 thẻ kiểm tra (`Creator Permissions`, `Liquidity`, `Whale Concentration`, `Buy vs Sell`, `Jupiter Slippage`, `Identity`), rê chuột qua biểu đồ 48h, sau đó bấm nút **`New Launch`** để thấy cảnh báo rủi ro và khóa nút swap khi token kém thanh khoản.
- **Lời thoại:**
  > *"Ngay khi mở web, hệ thống tự quét trực tiếp quyền Mint/Freeze onchain trên Solana RPC, kết hợp dữ liệu pool, top 10 cá voi và 300 giao dịch gần nhất từ CoinGecko Analyst API, rồi giả lập trượt giá thật qua Jupiter ở mức $50, $250 và $1,000. Với token mới tạo thanh khoản mỏng, GeckoShield lập tức cảnh báo đỏ và khóa nút swap trừ khi người dùng tự xác nhận."*

### 1:05 – 1:45 | Thanh toán VND bằng mọi Token (Solana Pay QR) & Ví + Solana Blink
- **Hình ảnh:** Chuyển sang **`Pay With Token`** chọn **`VND (₫)`** `500,000 VND` -> hiện mã QR Solana Pay kèm badge xác minh thanh khoản; chuyển nhanh sang **`My Wallet`** xem tổng tài sản quy đổi ra tiền Việt (`₫`) và điểm an toàn ví; quay lại chỉ vào **Solana Blink Preview**.
- **Lời thoại:**
  > *"Không chỉ kiểm tra token, GeckoShield còn hỗ trợ **Pay With Token**: chủ shop niêm yết giá bằng VNĐ, khách quét mã QR Solana Pay trả bằng SOL, USDC hoặc BONK bất kỳ sau khi đã kiểm tra đủ thanh khoản Jupiter. Cuối cùng, tab **My Wallet** tóm tắt toàn bộ tài sản SPL và Token-2022 trong ví ra tiền Việt và phát hiện token rác — kèm link **Solana Blink** chia sẻ trực tiếp lên X. Cảm ơn mọi người đã theo dõi!"*

### Mẫu Bài Đăng X cho STVN Winter Challenge
```text
Cập nhật sản phẩm mới tuần này cho #WinterChallenge #RaceUpdates cùng @SuperteamVN & @solana 🛡️

Mình vừa hoàn thiện GeckoShield — ứng dụng bảo vệ người dùng mới trên Solana trước khi swap:
🔹 Kiểm tra onchain Mint/Freeze Authority + Token-2022 trong 2 giây
🔹 Chấm điểm an toàn 6 lớp từ dữ liệu sống CoinGecko Analyst API & Jupiter Quote
🔹 Tạo mã QR Solana Pay niêm yết trực tiếp bằng VNĐ / USD / EUR
🔹 Tích hợp sẵn Solana Actions / Blinks v2 chặn giao dịch rủi ro cao

Repo & Demo: https://github.com/SQKhanh/st-geckoshield
```
