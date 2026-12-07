# Streamvirtooz — Pacote Completo e Portátil de Live para OBS Studio

Pacote profissional e 100% portável criado para o canal **VIRTOOZ** (live de jogos na **Twitch + YouTube** simultaneamente), com identidade visual **Medieval Rústica & Laranja Brasa** (brasão forjado, ferro batido, bronze envelhecido e fogo de forja), transições animadas **Stinger** com transparência, espaço configurável **E-CAN**, filtros de áudio de estúdio e **Painel de Direção Web** (estilo Stream Deck) para a pessoa encarregada operar a live.

---

## O que vem pronto neste pacote

| Recurso | Descrição |
| :--- | :--- |
| **Identidade Visual Medieval** | Brasão heráldico **VIRTOOZ** transparente (`assets/logo/virtooz_emblem.png`) + 3 fundos medievais rústicos em tons quentes de forja e laranja brasa. |
| **Transições Animadas (Stinger)** | 2 arquivos `.webm` em 1080p 60fps com transparência real e efeito sonoro (*whoosh*): **Principal Virtooz** (corte em 750ms) e **Destaque E-CAN** (corte em 700ms). |
| **7 Cenas Prontas no OBS** | `01 - Começando em Breve`, `02 - Bate-Papo`, `03 - Gameplay`, `04 - Destaque E-CAN`, `05 - Já Voltamos`, `06 - Encerramento` e `99 - PRIVACIDADE (Pânico)`. |
| **Espaço E-CAN (Cena + Pop-up)** | 3 artes visuais prontas + carrossel editável + QR Code SVG 100% offline + upload de novas imagens direto pelo navegador. |
| **Painel de Direção Web** | Mesa de corte estilo Stream Deck (`http://localhost:3456/panel/`) com controle direto do OBS via WebSocket, controle pelo celular no Wi-Fi, timers, tarjas animadas, alertas e **Botão Pânico**. |
| **Filtros de Áudio no Microfone** | Já pré-configurados na fonte `Microfone Virtooz`: Supressão de Ruído IA (RNNoise) → Noise Gate → Compressor → Limitador. |
| **Chat Unificado Medieval + Bot** | Fonte `Chat Unificado (Social Stream / SE)` já posicionada com CSS Medieval embutido + aba **Chat & Bot** no Painel com 11 comandos (`!ecan`, `!redes`, `!pix`...) e 3 timers prontos para copiar ([`chat/GUIA_CHAT_UNIFICADO_E_BOT.md`](chat/GUIA_CHAT_UNIFICADO_E_BOT.md)). |
| **Portabilidade em 1 Clique** | Scripts `.bat` para instalar no PC de teste e transferir tudo pronto para o PC de casa sem quebrar nenhum caminho! |

---

## Como usar no Windows (PC de Teste ou PC de Casa)

### Passo 1 — Pré-requisito único
Tenha o **OBS Studio** (versão 28 ou superior) e o **Node.js (LTS)** instalados no Windows. *(Não precisa rodar `npm install` — o projeto não usa nenhuma dependência externa!)*

### Passo 2 — Instalar todas as cenas no OBS (1 clique)
1. **Feche o OBS Studio** se estiver aberto.
2. Clique duas vezes em **`2_INSTALAR_CENAS_OBS.bat`**.
   - Ele gera automaticamente o arquivo `obs/Streamvirtooz.json` com os caminhos exatos do computador atual e instala direto no OBS (fazendo backup se já existir).

### Passo 3 — Iniciar os Overlays e o Painel de Direção (1 clique)
1. Clique duas vezes em **`1_INICIAR_STREAMVIRTOOZ.bat`**.
   - Isso liga o servidor local (`http://localhost:3456`) e abre o **Painel de Direção** no navegador.
   - Mantenha a janela preta do servidor aberta durante a live.
2. Abra o **OBS Studio** e clique no menu superior em **Coleção de Cenas → Streamvirtooz**.
3. Na primeira vez em cada PC, selecione apenas:
   - Na fonte **`Webcam Virtooz`** (clique duplo): escolha sua webcam na lista.
   - Na fonte **`Microfone Virtooz`** (clique duplo): escolha seu microfone (os 4 filtros de estúdio já estão configurados!).

### Passo 4 — Levar tudo pronto para o PC de Casa
Depois que você e a pessoa encarregada ajustarem textos, redes sociais, slides e imagens do **E-CAN** pelo Painel:
1. Clique duas vezes em **`3_EXPORTAR_PACOTE_CASA.bat`**.
2. Ele cria o arquivo `Streamvirtooz_PACOTE_CASA.zip` na sua Área de Trabalho com **todas as alterações salvas**.
3. No PC de casa, descompacte em `C:\Streamvirtooz`, dê clique duplo em **`2_INSTALAR_CENAS_OBS.bat`** e depois em **`1_INICIAR_STREAMVIRTOOZ.bat`** — tudo sobe idêntico em menos de 1 minuto!

---

## Guia de Multistream (Twitch + YouTube) e Otimização

Consulte o arquivo [`obs/GUIA_MULTISTREAM_TWITCH_YT.md`](obs/GUIA_MULTISTREAM_TWITCH_YT.md) para o passo a passo de:
- Conexão do **OBS WebSocket** com o Painel de Direção (e uso pelo celular no Wi-Fi);
- **Aitum Multistream** gratuito para Twitch + YouTube ao mesmo tempo;
- Chat unificado, Buffer de Repetição (cortes) e Faixa VOD da Twitch.
