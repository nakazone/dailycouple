#!/usr/bin/env python3
"""Gera o site oficial (web/) em português e inglês a partir de um só modelo.

Uso: python3 tools/site/build.py
Saída: web/index.html, web/en/index.html, web/privacidade.html, web/en/privacy.html,
web/termos.html, web/en/terms.html. Os textos seguem as regras do produto: tudo grátis,
sem anúncios, integrações nunca simuladas, avisos sem conteúdo, localização opcional.
"""
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'web'
APP = 'https://app.dailycouple.app'
SITE = 'https://www.dailycouple.app'

ICONS = {
    'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    'plane': '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    'calendar': '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M10 16l2 2 4-4"/>',
    'bell': '<path d="M10.27 21a2 2 0 0 0 3.46 0M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33"/>',
    'pin': '<path d="M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    'download': '<path d="M12 15V3M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5"/>',
    'heart': '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
}


def icon(name):
    return f'<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg></span>'


PT = {
    'credit': 'Um app desenvolvido por', 'studio_url': 'https://go-all.in',
    'stickers': {'saudade': 'Saudade', 'te_amo': 'Te amo', 'bom_dia': 'Bom dia', 'boa_noite': 'Boa noite', 'falta_pouco': 'Falta pouco', 'chegou': 'Cheguei bem', 'orgulho': 'Orgulho de você', 'abraco': 'Abraço apertado'},
    'wall_eyebrow': 'Figurinhas', 'wall_h2': 'Diga tudo num toque', 'wall_lead': 'Oito figurinhas com o laço do DailyCouple para mandar no bilhete ou reagir a um momento. Do bom dia ao abraço apertado.',
    'numbers': [('', 156, 'perguntas para conversar de verdade'), ('', 8, 'figurinhas para dizer tudo num toque'), ('', 2, 'relógios sempre à vista'), ('R$ ', 0, 'por todas as funções, para sempre')],
    'lang': 'pt-BR', 'og_locale': 'pt_BR', 'suffix': 'pt', 'home': '/', 'other_home': '/en/', 'other_label': 'English', 'other_lang': 'en',
    'privacy': '/privacidade', 'terms': '/termos',
    'title': 'DailyCouple: o app para casais a distância',
    'description': 'Os dois relógios, a melhor hora de conversar, um momento por dia e a contagem até o reencontro. Grátis e sem anúncios.',
    'skip': 'Pular para o conteúdo',
    'nav': [('#recursos', 'Recursos'), ('#computador', 'No computador'), ('#privacidade', 'Privacidade'), ('#perguntas', 'Perguntas')],
    'open': 'Abrir o app',
    'h1': 'Perto, <em>mesmo longe.</em>',
    'lead': 'O DailyCouple é feito para casais que vivem em cidades, países ou fusos diferentes. Os dois relógios, a melhor hora de conversar, um momento por dia e a contagem até o reencontro, num lugar só de vocês.',
    'cta': 'Começar grátis no navegador', 'cta2': 'Ver como funciona',
    'notes': ['Grátis de verdade', 'Sem anúncios', 'Português e inglês', 'iPhone e Android em breve'],
    'phone_alt': ['Tela Hoje do DailyCouple com os relógios do casal e a contagem até o reencontro', 'Pergunta do dia no DailyCouple'],
    'strip': [
        ('clock', 'Os dois relógios', 'A hora de cada um, sempre à vista, e o dia certo quando o outro já está no amanhã.'),
        ('heart', 'A melhor hora de falar', 'O app cruza os horários em que cada um está acordado e mostra a janela que serve para os dois.'),
        ('calendar', 'Planos sem confusão de fuso', 'Combinem um encontro e cada um vê no próprio horário. Remarcar sempre pede um novo sim.'),
        ('plane', 'Contagem até o reencontro', 'Os dias até a próxima visita, com a lista de preparativos da viagem.'),
    ],
    'feat_eyebrow': 'Recursos', 'feat_h2': 'Pequenos gestos, todos os dias',
    'feat_lead': 'Nada de feed infinito nem de metas que viram cobrança. Só o que ajuda vocês a se sentirem perto.',
    'features': [
        ('hoje', 'Hoje', 'Um começo de dia que já sabe onde o outro está',
         'A tela Hoje junta a foto de vocês, os dois relógios, a melhor hora para conversar e um passo simples para o dia.',
         ['Contagem até o próximo encontro', 'Status rápido: dormindo, trabalhando, com saudade…', '“Pensando em você” com um toque']),
        ('pergunta', 'Pergunta do dia', 'Conversas que não cabem no “e aí, tudo bem?”',
         'São 156 perguntas por tema. A resposta do outro só aparece depois que você responde a sua, e aí vocês conversam ali mesmo.',
         ['Perguntas leves, profundas e de distância', 'Pular uma pergunta quando não for o dia', 'Lembrar o par de responder, sem pressão']),
        ('hoje-bilhete', 'Bilhete desenhado', 'Um rabisco que chega no Hoje do outro',
         'Desenhe um coração, escreva “bom dia” ou mande uma figurinha da marca. Fica no Hoje do seu par por 48 horas.',
         ['Desenho à mão livre com desfazer', '8 figurinhas do DailyCouple', 'Responder com outro desenho']),
        ('momentos', 'Momentos e cartas', 'A história de vocês, guardada com cuidado',
         'Fotos e recados do dia viram um álbum a dois, com busca, linha do tempo e um resumo de cada mês. Cartas podem ficar trancadas até a data certa.',
         ['Reações com figurinha', 'Cartas para abrir depois', 'Fotolivro para imprimir ou salvar em PDF']),
        ('nos', 'Nosso espaço', 'Tudo o que vocês planejam e sonham juntos',
         'Desejos, surpresas que ficam em segredo até a revelação, tarefas e rituais, desafios a dois, músicas e séries para acompanhar juntos.',
         ['Surpresas nunca vazam antes da hora', 'Ideias prontas de encontros', 'Spotify e Trakt quando vocês quiserem conectar']),
    ],
    'desk_eyebrow': 'No computador', 'desk_h2': 'Também na tela grande',
    'desk_lead': 'Abra app.dailycouple.app no computador e tenha tudo em duas colunas, com menu lateral. No celular, funciona direto no navegador e pode ir para a tela de início.',
    'desk_alt': 'DailyCouple aberto no computador, com menu lateral e a tela Hoje em duas colunas',
    'free_eyebrow': 'Sem pegadinha', 'free_h2': 'Grátis. Todas as funções.',
    'free_lead': 'A maior reclamação sobre apps de casal é cobrança escondida. Aqui não existe plano pago, assinatura nem moeda virtual.',
    'free_items': [('Sem assinatura', 'Nenhuma função fica atrás de um paywall.'), ('Sem anúncios', 'O espaço de vocês não é vitrine.'), ('Sem sequência paga', 'Ninguém perde nada por um dia corrido.')],
    'priv_eyebrow': 'Privacidade', 'priv_h2': 'O que é de vocês fica com vocês',
    'priv_lead': 'Cada escolha do app parte de uma ideia simples: confiança se constrói com clareza.',
    'priv': [
        ('Avisos discretos', 'A tela bloqueada mostra só que chegou algo novo, nunca o conteúdo. E nada de avisos de madrugada no seu fuso.'),
        ('Localização só se você quiser', 'Você escolhe quando compartilhar e por quanto tempo. O ponto é aproximado, sem trilha, e para quando você decidir.'),
        ('Seus dados nas suas mãos', 'Exporte tudo em um arquivo quando quiser. Encerrar o vínculo ou excluir a conta é simples e definitivo.'),
    ],
    'steps_eyebrow': 'Como funciona', 'steps_h2': 'Em três passos',
    'steps': [
        ('Crie sua conta', 'Entre com seu e-mail, sem senha: o app manda um código. Leva menos de um minuto.'),
        ('Convide seu par', 'Mande o link ou o código. Quem convidou confirma que é a pessoa certa antes de conectar.'),
        ('Fiquem perto', 'Compartilhem o primeiro momento, respondam a pergunta do dia e marquem o próximo encontro.'),
    ],
    'faq_eyebrow': 'Perguntas', 'faq_h2': 'Perguntas frequentes',
    'faq': [
        ('É grátis mesmo?', 'Sim. Todas as funções são gratuitas, sem anúncios e sem assinatura. Não existe versão paga escondida.'),
        ('Preciso instalar alguma coisa?', 'Não. O DailyCouple funciona no navegador, no celular e no computador. No iPhone, adicione à Tela de Início para receber avisos. Os apps para iPhone e Android estão a caminho.'),
        ('Funciona com fusos e horários de verão diferentes?', 'Sim, esse é o centro do app. Cada um vê relógios, planos e lembretes no próprio fuso, inclusive quando um já está no dia seguinte.'),
        ('Meu par consegue ver onde estou?', 'Só se você ligar o compartilhamento, pelo tempo que escolher. A posição é aproximada, sem histórico de trajeto.'),
        ('E se a gente terminar?', 'Qualquer um pode encerrar o vínculo. O espaço compartilhado deixa de ser acessível e cada um pode exportar o que é seu antes.'),
        ('Em quais idiomas?', 'Português e inglês. Cada pessoa usa o idioma que preferir, mesmo no mesmo casal.'),
    ],
    'final_h2': 'Comecem hoje o próximo capítulo',
    'final_lead': 'Crie sua conta, convide seu par e mandem o primeiro momento.',
    'footer_tag': 'Feito para casais a distância.',
    'footer_links': [('/privacidade', 'Privacidade'), ('/termos', 'Termos'), (APP, 'Abrir o app')],
    'updated': 'Atualizado em 20 de dezembro de 2026.',
}

EN = {
    'credit': 'An app crafted by', 'studio_url': 'https://go-all.in',
    'stickers': {'saudade': 'Missing you', 'te_amo': 'Love you', 'bom_dia': 'Good morning', 'boa_noite': 'Good night', 'falta_pouco': 'Almost there', 'chegou': 'Got here safe', 'orgulho': 'So proud of you', 'abraco': 'Big hug'},
    'wall_eyebrow': 'Stickers', 'wall_h2': 'Say it all in one tap', 'wall_lead': 'Eight stickers with the DailyCouple ribbon to send in a note or react to a moment. From good morning to a big hug.',
    'numbers': [('', 156, 'questions for real conversations'), ('', 8, 'stickers to say it all in one tap'), ('', 2, 'clocks always in view'), ('$', 0, 'for every feature, forever')],
    'lang': 'en', 'og_locale': 'en_US', 'suffix': 'en', 'home': '/en/', 'other_home': '/', 'other_label': 'Português', 'other_lang': 'pt-BR',
    'privacy': '/en/privacy', 'terms': '/en/terms',
    'title': 'DailyCouple: the app for long-distance couples',
    'description': 'Both clocks, the best time to talk, one moment a day and the countdown to your next visit. Free, no ads.',
    'skip': 'Skip to content',
    'nav': [('#features', 'Features'), ('#desktop', 'On your computer'), ('#privacy', 'Privacy'), ('#faq', 'FAQ')],
    'open': 'Open the app',
    'h1': 'Close, <em>even far apart.</em>',
    'lead': 'DailyCouple is made for couples living in different cities, countries or time zones. Both clocks, the best time to talk, one moment a day and the countdown to your next visit, in a place that is just yours.',
    'cta': 'Start free in your browser', 'cta2': 'See how it works',
    'notes': ['Truly free', 'No ads', 'English and Portuguese', 'iPhone and Android coming soon'],
    'phone_alt': ['DailyCouple Today screen with both clocks and the countdown to the next visit', 'Question of the day in DailyCouple'],
    'strip': [
        ('clock', 'Both clocks', 'Each other’s time, always in view, and the right day when one of you is already in tomorrow.'),
        ('heart', 'The best time to talk', 'The app matches when each of you is awake and shows the window that works for both.'),
        ('calendar', 'Plans without time-zone mix-ups', 'Set a date and each of you sees it in your own time. Any change needs a new yes.'),
        ('plane', 'Countdown to your next visit', 'The days until you meet again, with a trip checklist.'),
    ],
    'feat_eyebrow': 'Features', 'feat_h2': 'Small gestures, every day',
    'feat_lead': 'No endless feed, no goals that turn into pressure. Just what helps you feel close.',
    'features': [
        ('hoje', 'Today', 'A start to the day that knows where they are',
         'Today brings together your couple photo, both clocks, the best time to talk and one simple step for the day.',
         ['Countdown to your next visit', 'Quick status: sleeping, at work, missing you…', '“Thinking of you” in one tap']),
        ('pergunta', 'Question of the day', 'Conversations that go beyond “how was your day?”',
         '156 questions by theme. Your partner’s answer shows up only after you answer yours, and then you talk right there.',
         ['Light, deep and long-distance questions', 'Skip a question when it’s not the day', 'Remind your partner to answer, no pressure']),
        ('hoje-bilhete', 'Drawn notes', 'A doodle that lands on their Today screen',
         'Draw a heart, write “good morning” or send a DailyCouple sticker. It stays on your partner’s Today screen for 48 hours.',
         ['Freehand drawing with undo', '8 DailyCouple stickers', 'Reply with a drawing']),
        ('momentos', 'Moments and letters', 'Your story, kept with care',
         'Photos and notes become an album for two, with search, a timeline and a monthly recap. Letters can stay locked until the right date.',
         ['Sticker reactions', 'Letters to open later', 'Photo book to print or save as PDF']),
        ('nos', 'Our space', 'Everything you plan and dream about together',
         'Wishes, surprises that stay secret until the reveal, tasks and rituals, challenges for two, music and shows to follow together.',
         ['Surprises never leak early', 'Ready-made date ideas', 'Spotify and Trakt when you choose to connect']),
    ],
    'desk_eyebrow': 'On your computer', 'desk_h2': 'Made for the big screen too',
    'desk_lead': 'Open app.dailycouple.app on your computer for a two-column layout with a side menu. On your phone it runs right in the browser and can go on your Home Screen.',
    'desk_alt': 'DailyCouple open on a computer, with a side menu and the Today screen in two columns',
    'free_eyebrow': 'No catch', 'free_h2': 'Free. Every feature.',
    'free_lead': 'The biggest complaint about couple apps is hidden billing. Here there is no paid plan, no subscription and no virtual currency.',
    'free_items': [('No subscription', 'No feature sits behind a paywall.'), ('No ads', 'Your space is not a billboard.'), ('No paid streaks', 'Nobody loses anything over a busy day.')],
    'priv_eyebrow': 'Privacy', 'priv_h2': 'What’s yours stays yours',
    'priv_lead': 'Every choice in the app starts from one idea: trust is built with clarity.',
    'priv': [
        ('Discreet notifications', 'The lock screen only shows that something new arrived, never the content. And no alerts in the middle of your night.'),
        ('Location only if you want', 'You choose when to share and for how long. It’s approximate, with no trail, and stops when you say so.'),
        ('Your data, in your hands', 'Export everything to a file whenever you like. Ending the connection or deleting your account is simple and final.'),
    ],
    'steps_eyebrow': 'How it works', 'steps_h2': 'Three steps',
    'steps': [
        ('Create your account', 'Sign in with your email, no password: the app sends you a code. It takes less than a minute.'),
        ('Invite your partner', 'Send the link or the code. Whoever invited confirms it’s the right person before you connect.'),
        ('Stay close', 'Share your first moment, answer the question of the day and plan your next date.'),
    ],
    'faq_eyebrow': 'FAQ', 'faq_h2': 'Frequently asked questions',
    'faq': [
        ('Is it really free?', 'Yes. Every feature is free, with no ads and no subscription. There is no hidden paid version.'),
        ('Do I need to install anything?', 'No. DailyCouple runs in the browser, on your phone and your computer. On iPhone, add it to your Home Screen to get notifications. iPhone and Android apps are on the way.'),
        ('Does it handle different time zones and daylight saving?', 'Yes, that’s the heart of the app. Each of you sees clocks, plans and reminders in your own time zone, even when one is already in tomorrow.'),
        ('Can my partner see where I am?', 'Only if you turn sharing on, for as long as you choose. It’s approximate, with no route history.'),
        ('What if we break up?', 'Either of you can end the connection. The shared space is closed and each of you can export your own content first.'),
        ('Which languages?', 'English and Portuguese. Each person picks their own, even within the same couple.'),
    ],
    'final_h2': 'Start your next chapter today',
    'final_lead': 'Create your account, invite your partner and send your first moment.',
    'footer_tag': 'Made for long-distance couples.',
    'footer_links': [('/en/privacy', 'Privacy'), ('/en/terms', 'Terms'), (APP, 'Open the app')],
    'updated': 'Last updated December 20, 2026.',
}


def head(L, title, description, path, alternate):
    return f'''<!DOCTYPE html>
<html lang="{L['lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description)}">
<link rel="canonical" href="{SITE}{path}">
<link rel="alternate" hreflang="{L['lang']}" href="{SITE}{path}">
<link rel="alternate" hreflang="{L['other_lang']}" href="{SITE}{alternate}">
<link rel="icon" href="/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#FFFCFB" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1C1518" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DailyCouple">
<meta property="og:locale" content="{L['og_locale']}">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(description)}">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}/img/og-{L['suffix']}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/fonts/Fraunces-600.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/site.css">
</head>
<body>
<a class="skip" href="#main">{L['skip']}</a>
'''


FLAG_BR = ('<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="3" fill="#009C3B"/>'
           '<path d="M14 3 25 10 14 17 3 10Z" fill="#FFDF00"/><circle cx="14" cy="10" r="4.2" fill="#002776"/>'
           '<path d="M9.9 9.2c2.8-.6 5.7-.1 8.1 1.3" stroke="#fff" stroke-width=".8" fill="none"/></svg>')
FLAG_US = ('<svg viewBox="0 0 28 20" aria-hidden="true"><g>'
           '<rect width="28" height="20" fill="#B22234"/>'
           + ''.join(f'<rect y="{y:.2f}" width="28" height="1.54" fill="#fff"/>' for y in [1.54 * i for i in range(1, 13, 2)])
           + '<rect width="12" height="10.8" fill="#3C3B6E"/>'
           + ''.join(f'<circle cx="{1.6 + 2.2 * c + (1.1 if r % 2 else 0):.1f}" cy="{1.4 + 2 * r:.1f}" r=".45" fill="#fff"/>' for r in range(5) for c in range(5 if r % 2 == 0 else 4))
           + '</g></svg>')


def flags(L):
    # Idioma por bandeira (pedido de Naka, 20/12/2026); o nome do idioma fica para leitores de tela.
    items = [('pt-BR', '/', 'Português (Brasil)', FLAG_BR), ('en', '/en/', 'English (US)', FLAG_US)]
    out = ''.join(
        f'<a class="flag{" on" if code == L["lang"] else ""}" href="{href}" hreflang="{code}" lang="{code}" aria-label="{name}"'
        f'{" aria-current=\"page\"" if code == L["lang"] else ""} title="{name}">{svg}</a>'
        for code, href, name, svg in items)
    return f'<div class="langs" role="group" aria-label="{"Idioma" if L["lang"] == "pt-BR" else "Language"}">{out}</div>'


def topbar(L, nav=True):
    links = ''.join(f'<a href="{L["home"] if not nav else ""}{h}">{escape(t)}</a>' for h, t in L['nav'])
    return f'''<header class="top" id="top">
  <div class="wrap">
    <a class="brand" href="{L['home']}" aria-label="DailyCouple">
      <img class="logo-light" src="/brand/logo.png" alt="" width="168" height="36">
      <img class="logo-dark" src="/brand/logo-white.png" alt="" width="168" height="36">
    </a>
    <nav aria-label="{'Seções' if L['lang'] == 'pt-BR' else 'Sections'}">
      {links}
    </nav>
    {flags(L)}
    <a class="btn btn-primary btn-small" href="{APP}">{escape(L['open'])}</a>
  </div>
</header>
'''


STICKER_LOOK = {
    'saudade': ('#FFF0F4', '#B03449', -6), 'te_amo': ('#CC4055', '#FFFFFF', 5), 'bom_dia': ('#F8F0EA', '#352A30', -3),
    'boa_noite': ('#352A30', '#FFF0F4', 6), 'falta_pouco': ('#ECA1B7', '#352A30', -5), 'chegou': ('#FFFFFF', '#B03449', 3),
    'orgulho': ('#F3E8DC', '#B03449', -4), 'abraco': ('#FBDCE5', '#B03449', 4),
}


def sticker(k, label, cls='', lang='pt'):
    # Figurinha recortada (tools/site/stickers.py): laço oficial + palavra, contorno branco.
    return f'<img class="sticker-img s-{k} {cls}" src="/img/stickers/{k}-{lang}.webp" alt="{'' if 'float' in cls else escape(label)}" height="110" loading="lazy" decoding="async">'


def credit(L, cls=''):
    # Assinatura do estúdio All In (logo enviado por Naka em 20/12/2026; versão clara no modo escuro).
    mark = ('<img class="logo-light" src="/brand/allin.png" alt="All In" width="47" height="24">'
            '<img class="logo-dark" src="/brand/allin-dark.png" alt="All In" width="47" height="24">')
    return f'<a class="credit {cls}" href="{L["studio_url"]}" rel="noopener" target="_blank">{escape(L["credit"])} {mark}</a>'


def footer(L):
    links = ''.join(f'<a href="{h}">{escape(t)}</a>' for h, t in L['footer_links'])
    return f'''<footer>
  <div class="wrap">
    <div class="foot-brand">
      <img class="logo-light" src="/brand/logo.png" alt="DailyCouple" width="132" height="28">
      <img class="logo-dark" src="/brand/logo-white.png" alt="DailyCouple" width="132" height="28">
      <span>{escape(L['footer_tag'])} © 2026 DailyCouple</span>
    </div>
    <nav aria-label="{'Rodapé' if L['lang'] == 'pt-BR' else 'Footer'}">{links}</nav>
    {flags(L)}
    {credit(L, 'foot-credit')}
  </div>
</footer>
<script src="/site.js" defer></script>
</body>
</html>
'''


def phone(src, alt, cls='', lazy=True, w=780, h=1560):
    loading = ' loading="lazy"' if lazy else ' fetchpriority="high"'
    return f'<div class="phone {cls}"><img src="{src}" alt="{escape(alt)}" width="{w}" height="{h}"{loading} decoding="async"></div>'


def words(html_text):
    # Título que sobe palavra por palavra (cada palavra num span com atraso próprio).
    out, i = [], 0
    for part in html_text.replace('<em>', ' <em> ').replace('</em>', ' </em> ').split():
        if part in ('<em>', '</em>'):
            out.append(part); continue
        out.append(f'<span class="w"><span style="--i:{i}">{part}</span></span>'); i += 1
    return ' '.join(out).replace('<em> ', '<em>').replace(' </em>', '</em>')


def home(L):
    s = L['suffix']
    ids = {'pt': ('recursos', 'computador', 'privacidade', 'como-funciona', 'perguntas'), 'en': ('features', 'desktop', 'privacy', 'how-it-works', 'faq')}[s]
    strip = ''.join(f'<li class="reveal" style="--d:{n}">{icon(i)}<strong>{escape(a)}</strong><p>{escape(b)}</p></li>' for n, (i, a, b) in enumerate(L['strip']))
    # História com o celular fixo (computador) e blocos empilhados (celular).
    steps_txt, screens, mobile = '', '', ''
    for n, (img, eyebrow, title, body, checks) in enumerate(L['features']):
        lis = ''.join(f'<li>{escape(c)}</li>' for c in checks)
        text = f'<p class="eyebrow">{escape(eyebrow)}</p><h3>{escape(title)}</h3><p>{escape(body)}</p><ul class="checks">{lis}</ul>'
        steps_txt += f'<article class="story-step" data-step="{n}">{text}</article>'
        screens += f'<img class="screen{" on" if n == 0 else ""}" data-screen="{n}" src="/img/{img}-{s}.webp" alt="{escape(title)}" width="780" height="1560" loading="lazy" decoding="async">'
        mobile += f'<article class="feature reveal"><div class="media">{phone(f"/img/{img}-{s}.webp", title)}</div><div>{text}</div></article>'
    dots = ''.join(f'<i data-dot="{n}"{" class=on" if n == 0 else ""}></i>' for n in range(len(L['features'])))
    nums = ''.join(f'<div class="num reveal" style="--d:{n}"><strong data-count="{v}" data-prefix="{escape(p)}">{escape(p)}{v}</strong><span>{escape(t)}</span></div>' for n, (p, v, t) in enumerate(L['numbers']))
    free = ''.join(f'<li class="reveal" style="--d:{n}">{escape(a)}<small>{escape(b)}</small></li>' for n, (a, b) in enumerate(L['free_items']))
    priv = ''.join(f'<div class="card reveal tilt" style="--d:{n}">{icon(ic)}<h3>{escape(a)}</h3><p>{escape(b)}</p></div>' for n, ((a, b), ic) in enumerate(zip(L['priv'], ['bell', 'pin', 'download'])))
    steps = ''.join(f'<li class="reveal" style="--d:{n}"><strong>{escape(a)}</strong><p>{escape(b)}</p></li>' for n, (a, b) in enumerate(L['steps']))
    faq = ''.join(f'<details class="reveal"><summary>{escape(q)}</summary><div class="ans"><p>{escape(a)}</p></div></details>' for q, a in L['faq'])
    notes = ''.join(f'<span>{escape(n)}</span>' for n in L['notes'])
    keys = list(STICKER_LOOK)
    wall = ''.join(f'<li>{sticker(k, L["stickers"][k], lang=s)}</li>' for k in keys)
    floats = ''.join(sticker(k, L['stickers'][k], f'float f{n}', lang=s) for n, k in enumerate(['te_amo', 'saudade', 'falta_pouco']))
    return head(L, L['title'], L['description'], L['home'], L['other_home']) + topbar(L) + f'''<div class="progress" aria-hidden="true"><i></i></div>
<main id="main">
<section class="hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="hero-copy">
      <p class="hero-badge reveal">{credit(L)}</p>
      <h1 class="split">{words(L['h1'])}</h1>
      <p class="lead reveal" style="--d:3">{escape(L['lead'])}</p>
      <div class="cta reveal" style="--d:4">
        <a class="btn btn-primary magnetic" href="{APP}"><span>{escape(L['cta'])}</span></a>
        <a class="btn btn-ghost" href="#{ids[3]}">{escape(L['cta2'])}</a>
      </div>
      <p class="note reveal" style="--d:5">{notes}</p>
    </div>
    <div class="phones" data-parallax>
      <div class="phone p1 layer" data-depth="-14"><img src="/img/pergunta-{s}.webp" alt="{escape(L['phone_alt'][1])}" width="780" height="1560" fetchpriority="high"></div>
      <div class="phone p2 layer" data-depth="22">
        <video class="screen-video" autoplay muted loop playsinline preload="auto" poster="/img/hoje-{s}.webp" aria-label="{escape(L['phone_alt'][0])}" width="780" height="1560">
          <source src="/media/hoje-{s}.mp4" type="video/mp4">
          <source src="/media/hoje-{s}.webm" type="video/webm">
        </video>
      </div>
      <div class="layer stickers" data-depth="40">{floats}</div>
    </div>
  </div>
</section>

<section class="wall">
  <div class="wrap">
    <div class="wall-board reveal">
      <div class="wall-copy">
        <p class="eyebrow">{escape(L['wall_eyebrow'])}</p>
        <h2>{escape(L['wall_h2'])}</h2>
        <p class="lead">{escape(L['wall_lead'])}</p>
      </div>
      <ul class="wall-grid" aria-label="{escape(L['wall_h2'])}">{wall}</ul>
    </div>
  </div>
</section>

<section class="strip">
  <div class="wrap"><ul>{strip}</ul></div>
</section>

<section class="section" id="{ids[0]}">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">{escape(L['feat_eyebrow'])}</p>
      <h2>{escape(L['feat_h2'])}</h2>
      <p class="lead">{escape(L['feat_lead'])}</p>
    </div>
    <div class="story">
      <div class="story-text">{steps_txt}</div>
      <div class="story-stage" aria-hidden="true">
        <div class="stage-sticky">
          <div class="halo"></div>
          <div class="phone big">{screens}</div>
          <div class="dots">{dots}</div>
        </div>
      </div>
    </div>
    <div class="stack">{mobile}</div>
  </div>
</section>

<section class="numbers">
  <div class="wrap">{nums}</div>
</section>

<section class="section desktop" id="{ids[1]}">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">{escape(L['desk_eyebrow'])}</p>
      <h2>{escape(L['desk_h2'])}</h2>
      <p class="lead">{escape(L['desk_lead'])}</p>
    </div>
    <div class="browser reveal" data-scrollshot>
      <div class="bar" aria-hidden="true"><i></i><i></i><i></i><span>app.dailycouple.app</span></div>
      <div class="viewport"><img src="/img/desktop-full-{s}.webp" alt="{escape(L['desk_alt'])}" width="1600" height="1796" loading="lazy" decoding="async"></div>
    </div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="free reveal">
      <div class="shine" aria-hidden="true"></div>
      <div>
        <p class="eyebrow">{escape(L['free_eyebrow'])}</p>
        <h2>{escape(L['free_h2'])}</h2>
        <p>{escape(L['free_lead'])}</p>
      </div>
      <ul>{free}</ul>
    </div>
  </div>
</section>

<section class="section" id="{ids[2]}">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">{escape(L['priv_eyebrow'])}</p>
      <h2>{escape(L['priv_h2'])}</h2>
      <p class="lead">{escape(L['priv_lead'])}</p>
    </div>
    <div class="cards">{priv}</div>
  </div>
</section>

<section class="section" id="{ids[3]}">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">{escape(L['steps_eyebrow'])}</p>
      <h2>{escape(L['steps_h2'])}</h2>
    </div>
    <ol class="steps"><span class="line" aria-hidden="true"></span>{steps}</ol>
  </div>
</section>

<section class="section" id="{ids[4]}">
  <div class="wrap">
    <div class="section-head reveal">
      <p class="eyebrow">{escape(L['faq_eyebrow'])}</p>
      <h2>{escape(L['faq_h2'])}</h2>
    </div>
    <div class="faq">{faq}</div>
  </div>
</section>

<section class="final">
  <div class="hearts" aria-hidden="true">{''.join(f'<i style="--x:{x}%;--t:{t}s;--s:{sz}"></i>' for x, t, sz in [(8, 0, 1), (22, 2.4, .7), (37, 1.2, 1.2), (55, 3.1, .8), (70, .6, 1), (84, 2, .6), (93, 3.6, .9)])}</div>
  <div class="wrap reveal">
    <div class="signature">
      <video class="sig-video" muted playsinline preload="none" width="960" height="540" aria-hidden="true" data-play-on-view>
        <source src="/media/escrita.mp4" type="video/mp4">
        <source src="/media/escrita.webm" type="video/webm">
      </video>
      <img class="sig-static" src="/brand/logo-white.png" alt="" width="420" height="89">
    </div>
    <h2>{escape(L['final_h2'])}</h2>
    <p class="lead">{escape(L['final_lead'])}</p>
    <div class="cta"><a class="btn btn-primary magnetic" href="{APP}"><span>{escape(L['cta'])}</span></a></div>
  </div>
</section>
</main>
''' + footer(L)


# Textos legais: descrevem o que o app faz hoje (código em api/ e mobile/). Revisar com
# quem responde legalmente pelo DailyCouple antes da publicação nas lojas.
PRIVACY_PT = '''<h1>Privacidade</h1>
<p class="updated">{updated}</p>
<p>O DailyCouple é um espaço privado para duas pessoas. Esta página explica, em linguagem simples, quais dados o app usa, para quê e o que você pode fazer com eles.</p>
<h2>O que guardamos</h2>
<ul>
<li><strong>Conta:</strong> e-mail, nome de exibição, idioma, fuso horário e, se você quiser, cidade e foto de perfil.</li>
<li><strong>O que vocês criam:</strong> momentos (fotos e recados), respostas, bilhetes, planos, cartas, desejos, surpresas e demais itens do Nosso espaço.</li>
<li><strong>Localização:</strong> só quando você liga o compartilhamento, pelo tempo que escolher. Guardamos o último ponto aproximado, sem histórico de trajeto.</li>
<li><strong>Avisos:</strong> o endereço técnico do navegador para enviar notificações, se você permitir.</li>
<li><strong>Integrações:</strong> se você conectar Spotify ou Trakt, guardamos a autorização de forma criptografada, só para as funções que você usa.</li>
</ul>
<h2>Para que usamos</h2>
<p>Só para o app funcionar para vocês dois: mostrar o que um compartilhou com o outro, calcular horários entre fusos, enviar avisos e códigos de acesso. Não vendemos dados, não mostramos anúncios e não usamos ferramentas de rastreamento ou de análise de terceiros.</p>
<h2>Quem vê o quê</h2>
<p>Seu par vê o que você compartilha no espaço do casal. Itens marcados como só seus continuam só seus. Surpresas ficam escondidas até a revelação. As notificações na tela bloqueada nunca mostram o conteúdo.</p>
<h2>Onde os dados ficam</h2>
<p>Usamos provedores para hospedar o serviço: Railway (servidor e banco de dados), Cloudflare (armazenamento de fotos e rede), Vercel (site) e Resend (envio dos códigos por e-mail). Eles processam os dados apenas para prestar esse serviço.</p>
<h2>Seus controles</h2>
<ul>
<li>Exportar todos os seus dados em um arquivo, em Conta.</li>
<li>Encerrar o vínculo com seu par a qualquer momento.</li>
<li>Excluir sua conta. A exclusão remove seus dados dos nossos sistemas.</li>
<li>Desligar avisos, compartilhamento de localização e integrações quando quiser.</li>
</ul>
<h2>Mudanças</h2>
<p>Se esta política mudar de forma importante, avisaremos no app antes de a mudança valer.</p>
'''

PRIVACY_EN = '''<h1>Privacy</h1>
<p class="updated">{updated}</p>
<p>DailyCouple is a private space for two people. This page explains, in plain language, what data the app uses, why, and what you can do about it.</p>
<h2>What we store</h2>
<ul>
<li><strong>Account:</strong> email, display name, language, time zone and, if you choose, city and profile photo.</li>
<li><strong>What you create:</strong> moments (photos and notes), answers, drawn notes, plans, letters, wishes, surprises and other items in Our space.</li>
<li><strong>Location:</strong> only when you turn sharing on, for as long as you choose. We keep the last approximate point, with no route history.</li>
<li><strong>Notifications:</strong> your browser’s technical address for sending notifications, if you allow them.</li>
<li><strong>Integrations:</strong> if you connect Spotify or Trakt, we store that authorization encrypted, only for the features you use.</li>
</ul>
<h2>Why we use it</h2>
<p>Only to make the app work for the two of you: show what one shared with the other, work out times across time zones, and send notifications and sign-in codes. We don’t sell data, show ads or use third-party tracking or analytics tools.</p>
<h2>Who sees what</h2>
<p>Your partner sees what you share in the couple space. Items marked as private stay private. Surprises stay hidden until the reveal. Lock-screen notifications never show the content.</p>
<h2>Where data lives</h2>
<p>We use providers to host the service: Railway (server and database), Cloudflare (photo storage and network), Vercel (website) and Resend (sign-in code emails). They process data only to provide that service.</p>
<h2>Your controls</h2>
<ul>
<li>Export all your data to a file, in Account.</li>
<li>End the connection with your partner at any time.</li>
<li>Delete your account. Deletion removes your data from our systems.</li>
<li>Turn off notifications, location sharing and integrations whenever you like.</li>
</ul>
<h2>Changes</h2>
<p>If this policy changes in an important way, we’ll let you know in the app before the change takes effect.</p>
'''

TERMS_PT = '''<h1>Termos de uso</h1>
<p class="updated">{updated}</p>
<p>Ao usar o DailyCouple você concorda com estes termos. Eles são curtos de propósito.</p>
<h2>O serviço</h2>
<p>O DailyCouple é um app gratuito, sem anúncios, para casais adultos que vivem a distância. Ele está em fase beta: funções podem mudar e, de vez em quando, algo pode sair do ar.</p>
<h2>Sua conta</h2>
<p>Você precisa ter 18 anos ou mais. Cada conta é pessoal. Mantenha seu e-mail seguro, porque é por ele que você entra.</p>
<h2>O que você publica</h2>
<p>O que você cria continua sendo seu. Você nos autoriza apenas a guardar e mostrar esse conteúdo para você e para seu par, para o app funcionar. Não publique nada que não tenha direito de compartilhar.</p>
<h2>Respeito</h2>
<p>O app é um espaço de cuidado. Não use o DailyCouple para vigiar, pressionar ou prejudicar outra pessoa. Podemos encerrar contas que façam isso.</p>
<h2>Encerrar</h2>
<p>Você pode encerrar o vínculo ou excluir sua conta quando quiser, pelo próprio app.</p>
<h2>Mudanças</h2>
<p>Se estes termos mudarem de forma importante, avisaremos no app antes.</p>
'''

TERMS_EN = '''<h1>Terms of use</h1>
<p class="updated">{updated}</p>
<p>By using DailyCouple you agree to these terms. They are short on purpose.</p>
<h2>The service</h2>
<p>DailyCouple is a free, ad-free app for adult couples living apart. It is in beta: features may change and, now and then, something may be unavailable.</p>
<h2>Your account</h2>
<p>You must be 18 or older. Each account is personal. Keep your email secure, since that’s how you sign in.</p>
<h2>What you post</h2>
<p>What you create stays yours. You only allow us to store and show that content to you and your partner so the app works. Don’t post anything you don’t have the right to share.</p>
<h2>Respect</h2>
<p>The app is a space of care. Don’t use DailyCouple to watch, pressure or harm another person. We may close accounts that do.</p>
<h2>Ending</h2>
<p>You can end the connection or delete your account whenever you like, in the app.</p>
<h2>Changes</h2>
<p>If these terms change in an important way, we’ll let you know in the app first.</p>
'''


def doc(L, title, body, path, alternate):
    return head(L, f'{title} · DailyCouple', L['description'], path, alternate) + topbar(L, nav=False) + f'''<main id="main" class="doc">
{body.format(updated=L['updated'])}
</main>
''' + footer(L)


def main():
    (ROOT / 'en').mkdir(exist_ok=True)
    out = {
        'index.html': home(PT),
        'en/index.html': home(EN),
        'privacidade.html': doc(PT, 'Privacidade', PRIVACY_PT, '/privacidade', '/en/privacy'),
        'en/privacy.html': doc(EN, 'Privacy', PRIVACY_EN, '/en/privacy', '/privacidade'),
        'termos.html': doc(PT, 'Termos de uso', TERMS_PT, '/termos', '/en/terms'),
        'en/terms.html': doc(EN, 'Terms of use', TERMS_EN, '/en/terms', '/termos'),
    }
    for name, html in out.items():
        (ROOT / name).write_text(html, encoding='utf-8')
        print('wrote', name, len(html))


if __name__ == '__main__':
    main()
