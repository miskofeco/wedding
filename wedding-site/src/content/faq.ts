import type { Question } from "./types";

// Questions are a proposal; `answer: null` renders „Odpoveď doplníme.“
// `id` is optional; `Faq.tsx` uses it to link an answer to a section.
export const faq: Question[] = [
  { question: "Kedy mám prísť do kostola?", answer: "Obrad začne o 15:00, usádzať sa ale začnite skôr, aby malo všetko hladký priebeh." },
  { question: "Kde zaparkujem?", answer: "Parkovanie je možné priamo v areáli Stodoly v Zlatníku na vyznačenom parkovisku." },
  { question: "Môžem prísť s deťmi?", answer: "Samozrejme sa tešíme aj na vašich najmenších." },
  { id: "oblecenie", question: "Čo si obliecť?", answer: "Ak sa chcete zladiť s farbami nášho dňa, budeme radi, podmienka to nie je. Hoci bude máj, večery vonku vedia byť ešte chladné a v noci sa môže ochladiť. Vezmite si so sebou bundu alebo teplejší sveter, aby ste s nami vydržali až do rána." },
  { question: "Čo s darmi?", answer: "S výberom svadobných darov si starosti nerobte, poteší nás príspevok do spoločného života. Kyticu pokojne vymeňte za žreb pre šťastie. Ktovie, možno budeme mať šťastie nielen v láske." },
  { question: "Kam poslať fotky z oslavy?", answer: "Pre jednoduché zdieľanie vašich spoločných fotiek zo svadby doplníme QR kód s odkazom." },
];
