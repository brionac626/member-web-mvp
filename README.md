# `member-web-mvp`

僅限 MVP 驗證與展示使用的會員系統前端 SPA（Vite + React 19 + TypeScript + Tailwind CSS v4），屬於三 Repo 架構之展示層：

* 架構文件與 OpenAPI 3.1 契約中樞：[`brionac626/member-system-demo`](https://github.com/brionac626/member-system-demo)
* Go 會員管理與驗證微服務：[`brionac626/member-service`](https://github.com/brionac626/member-service)

---

## 核心功能（4 大頁面）

1. **無密碼／OAuth 登入 (`/login`)**：6 位數 Email OTP（含 60 秒重寄倒數）與 Google OAuth 2.0 登入。
2. **OAuth 回調交換 (`/auth/callback`)**：防 React StrictMode 重複執行的一次性 `exchange_code` 交換。
3. **個人中心 (`/profile`)**：檢視個人資料與已綁定登入方式、白名單欄位編輯（`display_name`、`avatar_url`）、軟刪除自己帳號。
4. **管理員專區 (`/admin/users`、`/admin/audit-logs`)**：僅 `admin` 角色可見，支援全體會員搜尋／分頁／新增／修改角色與停權／軟刪除，以及稽核紀錄篩選與 JSON Diff 檢視。

### 安全設計亮點
* **Access Token 僅存記憶體（Memory）**，不寫入 `localStorage`。
* **Single-Flight Refresh 鎖**：多個併發請求同時收到 `401` 時共用單一 `POST /v1/auth/refresh`，避免觸發後端的 Refresh Token 重用偵測。
* 所有請求自動附帶 `X-Source-Service: member-web-mvp` 供後端稽核紀錄標註來源。

---

## 本地開發與全端聯調

### 1. 啟動後端微服務（於 `member-service`）
```bash
docker compose up --build
```
（預設 `EMAIL_PROVIDER=console` 會將 6 位數 OTP 印於後端容器 Log，且 `admin@example.com` 首次登入即自動成為管理員。）

### 2. 啟動 MVP 前端
```bash
cp .env.example .env
pnpm install
pnpm dev
```
開啟 `http://localhost:5173`，所有 `/api/*` 請求將由 Vite 開發伺服器自動代理至 `http://localhost:8080`。

### 3. 與中央 OpenAPI 契約同步型別
```bash
# 讀取相鄰目錄 ../member-system-demo/contracts/openapi.yaml
pnpm gen:api

# 或直接從 GitHub main 讀取
pnpm gen:api:remote
```

### 4. 型別檢查、測試與打包
```bash
pnpm typecheck
pnpm test
pnpm build
```

---

## Cloudflare Pages 部署指南（GitHub Actions + Wrangler）

本專案採用 **Git Tag（`v*`）觸發 GitHub Actions** 進行 Direct Upload（見 [`.github/workflows/deploy-prod.yml`](.github/workflows/deploy-prod.yml)）；`main` 分支僅執行 CI 檢查。

1. 先於 Cloudflare Dashboard 建立空的 Pages 專案，並在 **Settings → Variables and Secrets（Production）** 設定執行期環境變數：
   * **尚未綁定自訂網域（目前模式，走內建 Pages Function 反代）**：建置維持 `VITE_API_BASE_URL=/api`，於 Cloudflare Pages 設定 `MEMBER_API_ORIGIN=https://<你的-cloud-run-url>`（勿加結尾斜線），即可同源運作 `SameSite=Lax` HttpOnly Cookie。
   * **已綁定同一主網域子網域**（如 `member-mvp.yourdomain.com` 與 `member-api.yourdomain.com`）：可改將建置環境變數設為 `VITE_API_BASE_URL=https://member-api.yourdomain.com`。
2. 於 GitHub Repo 的 **`prod` Environment** 設定：
   * **Secrets**：`CLOUDFLARE_API_TOKEN`（最小權限：`Account > Cloudflare Pages > Edit`）、`CLOUDFLARE_ACCOUNT_ID`
   * **Variables**：`CF_PAGES_PROJECT`、`PROD_FRONTEND_URL`
   * （完整一次性設定步驟請見 [`member-system-demo/docs/prod-cicd-setup.md`](https://github.com/brionac626/member-system-demo/blob/main/docs/prod-cicd-setup.md)）
3. 推送 `v*` tag（如 `git tag v0.1.1 && git push origin v0.1.1`），CI 通過後會以 `npx --yes wrangler@4 pages deploy dist --branch=main` 部署並自動對 `<PROD_FRONTEND_URL>/api/health` 執行 Smoke Test。
   * 註：刻意使用 `npx --yes wrangler@4` 而非 `cloudflare/wrangler-action`，以避免在 `pnpm@12` 環境下動態安裝 `workerd` 觸發 `ERR_PNPM_IGNORED_BUILDS`，同時保持 `package.json` 與 `pnpm-lock.yaml` 精簡。
4. 記得將前端的回調網址 `https://<你的前端網域>/auth/callback` 加入後端的 `OAUTH_ALLOWED_REDIRECT_URIS`，並將前端 Origin 加入 `CORS_ALLOWED_ORIGINS`。
