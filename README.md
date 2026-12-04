# ViVi AI Creator Studio（第一階段）

五位 AI 員工接力的小廢片製片工作室。員工動畫由後端事件驅動，不是假演出。

## 啟動
```
cp .env.example .env     # 填 ANTHROPIC_API_KEY；不填就是示範模式
npm start                # http://localhost:3000
```

## 換成你的 3D 公仔員工圖
把圖放到 `public/assets/staff/`，檔名固定：
`analyst.png` `director.png` `producer.png` `editor.png` `marketer.png`
（沒有圖時會顯示佔位頭像）

## 換技能
`skills/*.md`：`project-rules.md` 是共用宗旨（目前是暫代版，請貼入 V4 原文），`characters.md` 是角色資產庫。
改完不用重啟。

## 即夢手動站（不需要任何 API 申請）
製作師定稿後流程會停下：成果分頁有「首幀圖／各段影片提示詞」卡片，一鍵複製到即夢生成；
把生成的圖片或影片傳回網頁（png/jpg/webp/mp4/mov，單檔 500MB 內，存在 `data/uploads/`），按「繼續」即可。

## 目前有 / 還沒有
有：五站接力、編劇室討論（1 輪）、導演模式批准、失敗後單站重做、員工對話、費用估算。
還沒有：影片／圖片生成 API、真的剪輯與封面合成、Notion 歸檔、登入與歷史作品、影片網址拆解（目前只吃文字）。
