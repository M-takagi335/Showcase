# Showcase — 日常の展示室

なんでも飾ってアートにする。身近な物の写真を切り抜き、ガラスケースに飾って、見る角度を変えながら鑑賞できる静的 Web アプリです。

## ローカル実行

Node.js 22.12 以上で `npm ci`、`npm run dev` を実行します。本番用の静的成果物は `npm run build` で `dist/` に生成され、`npm run preview` で確認できます。カメラを利用するには HTTPS または localhost が必要です。

## 作品の編集と保存

写真は最長辺 1,400 px に縮小されます。自動背景除去の後、消去・復元ブラシで調整できます。展示画面ではケース、台座、照明、影、背景と説明パネルを設定できます。ドラッグで鑑賞角度を変更し、鑑賞画面で幅 2,000 px の PNG を出力できます。作品を保存すると元画像、マスク、設定やサムネイルを IndexedDB に格納します。ブラウザのデータを削除すると保存作品も消えます。写真は端末内で処理します。

## 実装とライセンス

- `scene.js` — Three.js（MIT）でガラス、台座、床、壁、照明を描画し、切り抜いた写真と Canvas で組んだ作品ラベルをテクスチャとして配置します。影は写真のアルファを光源の位置から投影した近似です。
- `mask.js` — ONNX Runtime Web（MIT）で U²-Netp（Apache-2.0）を実行します。モデルは [rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) が配布する変換済みファイルです。モデルと WASM はサイトと同じオリジンから取得します。[U²-Net 原典・ライセンス](https://github.com/xuebinqin/U-2-Net)
- `examples.js` — 展示見本の題材はプロジェクト内で描画したオリジナル素材です。
- `storage.js` — IndexedDB への保存・再読込・削除を扱います。
- `vite.config.js` — ランタイム、モデルとライセンスを静的成果物に同梱します。ビルドに使用する Vite は MIT ライセンスです。

U²-Net: Xuebin Qin, Zichen Zhang, Chenyang Huang, Masood Dehghan, Osmar Zaiane, and Martin Jagersand. “U²-Net: Going Deeper with Nested U-Structure for Salient Object Detection.” Pattern Recognition 106 (2020), 107404.

## ロリポップ！デプロイナウ

プロジェクト作成時はフレームワークを `static`、インストールを `npm ci`、ビルドを `npm run build`、公開ディレクトリを `dist` に指定します。既存プロジェクトへの更新は、そのプロジェクト ID を使って `lolipop deploy --project <id>` を実行します。

[公式 CLI 手順](https://deploy.lolipop.jp/skills/lolipop-cli.md)
