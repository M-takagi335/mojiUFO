# 文字のUFOキャッチャー

2本爪のクレーンでひらがなを集め、好きな順に並べてことばを作るブラウザゲームです。

## ローカル起動

Node.js 22 と npm を使用します。

```sh
npm ci
npm start
```

ブラウザで [http://127.0.0.1:4173](http://127.0.0.1:4173) を開きます。

## 遊び方

- 「右へ」を押し続け、狙った位置で離すと降下します。キーボードではボタンにフォーカスしてスペースキーか Enter キーを使えます。端に着くと横移動が止まります。その場から降下したい場合は「降下」も使えます。
- 左の獲得口に落ちた文字がストックに入ります。「配置シャッフル」は盤面に残った文字を落とし直します。
- 7文字集めるか「終了」を押したら、ことばに使う文字を選びます。選んだ文字はドラッグするか2枚を順に選んで入れ替えられます。
- 「完成！」を押すと、選んだ文字列がこのブラウザのことばコレクションに保存されます。結果画面にはJMdictに読みが掲載されているかを表示します。

## ビルド

`npm run build` で `dist/` に静的サイトを出力します。入力ファイル、物理ライブラリ、ひらがなフォントをまとめて配信できます。

## 辞書データ

© Jim Breen and the Electronic Dictionary Research and Development Group. [JMdict](https://www.edrdg.org/dokuwiki/doku.php?id=wiki_index.php_jmdict-edict_dictionary_project) の読みを正規化し、7文字以下の読みの一覧を [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html) で配布しています。

月次で `npm run dictionary:update` を実行し、更新された `data/jmdict-readings.txt` をコミットして再デプロイします。公式の gzip ファイルを取得済みの場合は `npm run dictionary:update -- <JMdict_e.gzのパス>` でも更新できます。

ゲームの仕様は [docs/SPECIFICATION.md](docs/SPECIFICATION.md) を参照してください。
