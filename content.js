// 網站上的文字都在這裡改。留空 "" 的欄位不會顯示在網站上。
window.CONTENT = {
  schoolName: "美術教室",          // 教室名稱
  phone: "",                       // 例：02-1234-5678
  lineUrl: "",                     // LINE 官方帳號加好友連結
  email: "",
  address: "",
  hours: "",                       // 例：週二至週日 10:00–20:00
  licenseNo: "",                   // 補習班立案字號

  // 正式網址，結尾不要加 /。部署時用來產生 sitemap、canonical、結構化資料，一定要填。
  siteUrl: "",                     // 例：https://www.example-art.tw
  // 一句話介紹教室，會出現在搜尋結果、分享預覽和 AI 摘要（llms.txt）
  description: "蠟筆、拼貼、素描、水彩、油畫、漫畫與陶土課程，依年齡與程度分班，可線上預約試上。",
  city: "",                        // 例：台北市大安區，讓「附近的美術教室」搜尋找得到

  // Cloudflare Turnstile 的 Site Key（公開的那一把），防止機器人灌表單。
  // Secret Key 不要寫在這裡，要設在 Cloudflare Worker 的密碼 TURNSTILE_SECRET。
  turnstileSiteKey: "",

  // 表單收件網址。留空就送到同網站的 /api/trial（Cloudflare Worker，見 src/trial.js），通常不用改。
  formEndpoint: "",

  // short 請維持兩個字，會以大字排在梨的左右兩側
  // price 留空會顯示「學費請洽教室」；schedule 留空則不顯示
  courses: [
    { id: "crayon", short: "蠟筆", name: "幼兒蠟筆", age: "4–6 歲", price: "", schedule: "",
      desc: "用蠟筆、水彩和色紙畫身邊的東西，練習握筆、配色，也練習把想到的畫出來。" },
    { id: "collage", short: "拼貼", name: "兒童創作", age: "7–12 歲", price: "", schedule: "",
      desc: "剪貼、壓印和彩繪輪流上場。每個主題先看畫家怎麼做，再做自己的版本。" },
    { id: "sketch", short: "素描", name: "素描基礎", age: "12 歲以上", price: "", schedule: "",
      desc: "從石膏幾何體開始，學構圖、比例和明暗，再進到靜物與人像。" },
    { id: "water", short: "水彩", name: "水彩", age: "12 歲以上", price: "", schedule: "",
      desc: "學控制水分、疊色和留白，題材從單一水果慢慢畫到風景。" },
    { id: "oil", short: "油畫", name: "油畫", age: "16 歲以上", price: "", schedule: "",
      desc: "從打底、調色到完成一幅畫布作品。沒有基礎的人會先從臨摹開始。" },
    { id: "comic", short: "漫畫", name: "漫畫與分鏡", age: "9 歲以上", price: "", schedule: "",
      desc: "設計角色、畫表情、排分格，最後把一個短篇故事畫完。" },
    { id: "clay", short: "陶土", name: "陶土手作", age: "7 歲以上", price: "", schedule: "",
      desc: "用手捏、泥條和陶板成形，做出杯子、盤子或小雕塑。" }
  ],

  steps: [
    { title: "留下聯絡方式", text: "填好預約表單，告訴我們年齡和想上的課。" },
    { title: "確認時段", text: "教室會打電話跟你約時間，並說明要準備什麼。" },
    { title: "試上一堂", text: "實際跟著老師畫一次，看看難度和上課氣氛合不合適。" },
    { title: "決定要不要報名", text: "老師會建議適合的班別，你考慮好再回覆。" }
  ],

  // 有照片後，把圖檔放進 site/photos，再加到這裡；沒有資料時整區隱藏。
  // 例：{ image: "photos/work-01.jpg", title: "作品名稱", note: "水彩，10 歲", alt: "描述畫面內容，給看不到圖的人" }
  works: [],
  // 例：{ image: "photos/teacher-01.jpg", title: "老師姓名", note: "學歷或專長" }
  teachers: [],

  faq: [
    { q: "完全沒學過可以報名嗎？", a: "可以。請在表單備註寫「沒有基礎」，我們會建議適合的班別。" },
    { q: "不確定該選哪一班怎麼辦？", a: "課程選「還不確定」就好。教室聯絡時會依年齡和經驗建議班別。" },
    { q: "試上後一定要報名嗎？", a: "不用，試上後再決定。" },
    { q: "上課要穿什麼？", a: "穿弄髒也沒關係的衣服，顏料和陶土有時不容易洗掉。" }
  ]
};
