import { fuji, wave } from './landscapes.mjs';
import { cat, frog } from './animals.mjs';
import { faces, dance, ghost } from './people.mjs';

export const works = [fuji, cat, faces, frog, wave, dance, ghost];
export const references = {
  fuji: {
    title: '富嶽三十六景 凱風快晴', institution: 'メトロポリタン美術館 JP9', date: '1830–32年頃', rights: 'Public Domain',
    url: 'https://www.metmuseum.org/art/collection/search/36490', image: new URL('./reference/fuji.jpg', import.meta.url).href,
    note: '複製図版と比較すると、山頂の位置と左右の裾の傾斜、左を横切る白い雲が見どころ。数式画では画面下の樹冠を周期関数で展開した。',
  },
  cat: {
    title: '北斎漫画 二編「ねこ」', institution: 'すみだ北斎美術館「北斎師弟対決！」資料 p. 5', date: '1815年', rights: '資料の画像は外部で参照',
    url: 'https://cdn.kyodonewsprwire.jp/prwfile/release/M104890/202001125617/_prw_PR1fl_1j8U63Y4.pdf#page=5',
    note: '比較図上段左。正面を向いて背を丸め、尾を上向きに反らす猫を参照した。毛色と草の構成、まばたき・尾の動きは本作の解釈。',
  },
  faces: {
    title: '北斎漫画 十編「百面相」', institution: 'ジャパンサーチ／立命館大学ARC、Leiden RV 1353-43B-10・コマ018', date: '1819年', rights: '原典図版は所蔵機関の条件に従う',
    url: 'https://jpsearch.go.jp/en/item/arc_books-RV_1353_43B_10_?info=https://www.arc.ritsumei.ac.jp/images/PB/Scaler/iiif/Leiden!Books!Drawer!1353-43B!1353-43B-10!1353-43B-10_018/info.json',
    note: '見開きの左上段に複数の百面相。顔を引っ張って見せる変形を参考に、一人の人物の眉と口を連続変形できるよう構成した。',
  },
  frog: {
    title: '北斎漫画 初編「蛙」', institution: '太田記念美術館「浮世絵のカエルたちをご紹介します」掲載図', date: '1814年', rights: '資料の画像は外部で参照',
    url: 'https://otakinen-museum.note.jp/n/n29a8b217ba59',
    note: '掲載図の初編に見える二匹を参照。大きな眼、背に畳まれる後脚、地面に沿う趾を残し、跳躍と水辺を加えた。',
  },
  wave: {
    title: '富嶽三十六景 神奈川沖浪裏', institution: 'メトロポリタン美術館 JP1847', date: '1830–32年頃', rights: 'Public Domain',
    url: 'https://www.metmuseum.org/art/collection/search/45434', image: new URL('./reference/wave.jpg', import.meta.url).href,
    note: '巻き波と富士の大きさの対比、白い爪、藍の縞、三艘の舟を参照。波頭の分枝規則と舟が浮く位置を数式画として再構成した。',
  },
  dance: {
    title: '北斎漫画 三編「踊り」', institution: 'すみだ北斎美術館', date: '1815年', rights: '資料の画像は外部で参照',
    url: 'https://hokusai-museum.jp/modules/Collection/collections/view/95?lang=ja',
    note: '菅笠を着けた踊り手の連続ポーズを参照。重心の移動と袖・裾の位相差を別々に調整できる。',
  },
  ghost: {
    title: '百物語 こはだ小平二', institution: 'ミネアポリス美術館 56.52.3', date: '1831–32年頃', rights: 'Public Domain',
    url: 'https://collections.artsmia.org/art/65734/the-ghost-of-kohada-koheiji-katsushika-hokusai',
    note: '念珠をつけて蚊帳をのぞく骸骨の構図を採用した。蚊帳の縁の角度、眼と顎、指の伸縮で怪異が近づく印象を作った。',
  },
};
