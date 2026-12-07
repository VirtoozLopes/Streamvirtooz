# Guia Rápido: Chat Unificado Medieval (Twitch + YouTube) e Kit de Comandos do Bot

Tudo aqui foi feito para **economizar tempo** e deixar o chat da live do **Virtooz** 100% integrado à estética **Medieval Rústica & Laranja Brasa**.

---

## Parte 1 — Chat Unificado (Twitch + YouTube juntos) com Tema Medieval Automático

A fonte **`Chat Unificado (Social Stream / SE)`** já vem **posicionada no espaço exato da cena `02 - Bate-Papo`** e **com o CSS Medieval já aplicado automaticamente no OBS**!

### Como ligar em 2 minutos usando o Social Stream Ninja (Grátis, sem conta)
1. Instale a extensão gratuita **Social Stream Ninja** no Chrome ou Edge (pesquise no GitHub `steveseguin/social_stream` ou na Chrome Web Store).
2. Abra a página da sua live da **Twitch** e do **YouTube** no navegador (ou abra o chat pop-out de cada uma).
3. Clique no ícone da extensão **Social Stream Ninja**, ligue o interruptor superior e copie o link **"Overlay / Dock URL"** (marque `?transparent` ou use o link do *Featured / Overlay*).
4. No OBS Studio, dê clique duplo na fonte **`Chat Unificado (Social Stream / SE)`** (na cena `02 - Bate-Papo`) e **cole essa URL no campo URL**.
5. Pronto! As mensagens da Twitch e do YouTube já aparecem juntas com o visual **Medieval Rústico & Laranja Brasa**!

> **Quer usar StreamElements em vez do Social Stream Ninja?**
> Abra o **Painel de Direção → aba `Chat & Bot`** e clique em **Copiar CSS — StreamElements**, depois cole no campo *CSS Personalizado* da fonte no OBS (ou no Custom CSS do widget no site do StreamElements).

> **Dica na cena `03 - Gameplay`:** existe também uma cópia discreta da fonte `Chat Unificado (Social Stream / SE)` no canto superior direito da gameplay, inicialmente oculta (olhinho fechado). Se quiser mostrar o chat durante jogos mais calmos, é só clicar no olhinho!

---

## Parte 2 — Kit de Comandos Automáticos (Twitch & YouTube)

> **Automação no Painel:** Na aba **`Chat & Bot`** do Painel de Direção (`http://localhost:3456/panel/`), todos os comandos abaixo já aparecem **preenchidos automaticamente** com seus `@`, link do **E-CAN**, **LivePix**, **horários** e **setup** que você salvou no painel — com botão **Copiar** em 1 clique!

### Bot Recomendado (funciona na Twitch + YouTube)
- **StreamElements** (gratuito, nuvem, funciona na Twitch e no YouTube) ou **Nightbot** (gratuito, nuvem, Twitch + YouTube).

### Comandos Essenciais

| Comando | Texto Recomendado (personalize no Painel) |
| :--- | :--- |
| `!ecan` | `Conheça o espaço E-CAN! Escaneie o QR Code na tela ou acesse: [LINK_ECAN]` |
| `!redes` | `Siga o Virtooz em todas as redes: Twitch: [TWITCH] \| YouTube: [YOUTUBE] \| IG: [INSTAGRAM] \| TikTok: [TIKTOK]` |
| `!pix` / `!livepix` | `Quer fortalecer a forja e mandar mensagem na tela? Apoie via LivePix: [LIVEPIX]` |
| `!discord` | `Entre na nossa Guilda do Discord para jogar junto e receber avisos de live: [DISCORD]` |
| `!horario` | `Nossas lives acontecem: [HORARIO]. Ative as notificações para não perder!` |
| `!setup` | `Setup do Virtooz: [SETUP]` |
| `!multistream` | `Estamos AO VIVO na Twitch e no YouTube ao mesmo tempo! Assista onde preferir e cola no chat.` |
| `!clip` | `Curtiu a jogada? Na Twitch clique no ícone de Clipe; no YouTube clique em Clipe abaixo do vídeo e marque @virtooz!` |
| `!lurk` | `Valeu demais pelo lurk! Pode deixar a forja acesa no fundo, bom descanso e volta quando puder!` |
| `!regras` | `Regras da Guilda: 1) Respeito acima de tudo • 2) Sem spam ou links sem permissão • 3) Sem spoilers de jogos • 4) Divirta-se!` |
| `!comandos` | `Comandos disponíveis: !ecan • !redes • !pix • !discord • !horario • !setup • !clip • !lurk • !regras` |

---

## Parte 3 — Mensagens Automáticas (Timers do Chat)

Configure estes 3 timers no **StreamElements → Chat Bot → Timers** (ou **Nightbot → Timers**) com mínimo de **5 linhas no chat** para não virar spam quando o chat estiver quieto:

1. **Timer E-CAN (a cada 15 minutos):**
   > `Já conhece o espaço E-CAN? Confira os detalhes na tela, aponte a câmera pro QR Code ou digite !ecan no chat!`
2. **Timer Seguir & Notificações (a cada 20 minutos):**
   > `Curtindo a gameplay? Deixe o like no YouTube, siga na Twitch e ative o sininho para acompanhar todas as lives do Virtooz! Digite !redes`
3. **Timer Comunidade & Apoio (a cada 25 minutos):**
   > `Quer jogar com a galera ou fortalecer o canal? Entre no Discord (!discord) ou mande uma mensagem na tela pelo LivePix (!pix)!`
