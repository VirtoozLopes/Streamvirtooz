# Guia Rápido: Multistream (Twitch + YouTube), Áudio e Performance no OBS

Este guia complementa o pacote **Streamvirtooz** para deixar a live de jogos do Virtooz pronta para transmitir na **Twitch e no YouTube ao mesmo tempo** com qualidade profissional e custo zero.

---

## 1. Ativar o Controle pelo Painel de Direção (OBS WebSocket)

1. No OBS Studio, clique no menu superior em **Ferramentas → Configurações do Servidor WebSocket**.
2. Marque **Ativar servidor WebSocket**.
3. Deixe a porta padrão `4455`.
4. Clique em **Mostrar informações de conexão** e copie a **Senha** (ou desmarque "Ativar autenticação" se estiver em rede doméstica segura).
5. No **Painel de Direção** (`http://localhost:3456/panel/`), clique em **Config OBS WebSocket**, cole a senha e clique em **Conectar ao OBS**.

> **Dica para o operador:** você pode abrir o endereço Wi-Fi mostrado na aba **Preview & Checklist** em um **celular ou tablet** na mesma rede e usar como **Stream Deck sem fio**!

---

## 2. Transmitir na Twitch e YouTube ao Mesmo Tempo (Grátis)

A forma mais limpa e gratuita hoje, sem marca d'água e direto dentro do OBS:

1. Baixe e instale o plugin gratuito **Aitum Multistream** (site oficial: `aitum.tv/products/multi`).
2. Reinicie o OBS — aparecerá um painel lateral **Aitum Multistream**.
3. Configure sua **Transmissão Principal** no OBS (Configurações → Transmissão) para a **Twitch** (conectando sua conta).
4. No painel **Aitum Multistream**, clique em **Adicionar Saída (Add Output)**:
   - **Nome:** `YouTube`
   - **Servidor RTMP:** `rtmp://a.rtmp.youtube.com/live2`
   - **Chave de Transmissão:** copie no **YouTube Studio → Transmitir ao vivo**.
   - **Vídeo:** deixe em *"Usar configurações do OBS"* (ou coloque 8000–10000 kbps no YouTube se sua internet de upload for > 25 Mbps, pois o YouTube aceita bitrate maior que a Twitch!).
   - Marque **Iniciar/Parar com a transmissão principal** — assim, ao clicar em **Iniciar Transmissão** no OBS, as duas lives abrem juntas automaticamente!

---

## 3. Configurações Recomendadas para Live de Jogos (1080p 60fps)

Em **Configurações → Saída (Modo Avançado → Transmissão)**:
- **Encoder de Vídeo:**
  - Placa NVIDIA (GTX 16xx / RTX 20xx / 30xx / 40xx): **NVIDIA NVENC H.264**
  - Placa AMD: **AMD HW H.264**
- **Controle de Taxa:** `CBR`
- **Taxa de Bits (Bitrate):** `6000 kbps` (máximo recomendado pela Twitch; se sua internet tiver menos de 12 Mbps de upload, use `4500 kbps` em 720p60 ou 936p60).
- **Intervalo de Keyframe:** `2 s`
- **Predefinição (NVENC):** `P5` ou `P6` (Boa qualidade / Baixo impacto no FPS do jogo)
- **Ajuste:** `Alta Qualidade`
- **Modo Multipass:** `Duas passadas (1/4 da resolução)`

Em **Configurações → Vídeo**:
- **Resolução de Base (Tela):** `1920x1080`
- **Resolução de Saída (Escala):** `1920x1080`
- **FPS:** `60`

---

## 4. Chat Unificado (Twitch + YouTube juntos na tela e para ler)

Como a live estará nas duas plataformas, use uma ferramenta gratuita para juntar os dois chats em uma única janela:
- **Social Stream Ninja** (gratuito, open-source, extensão de navegador + overlay de chat limpo)
- **Casterlabs Caffeinated** (gratuito, excelente para Twitch + YouTube juntos)

Depois, basta adicionar a URL de overlay do chat como **Fonte de Navegador** dentro da cena `02 - Bate-Papo (Just Chatting)`, posicionada no espaço reservado à direita (`x: 1372, y: 196, largura: 488, altura: 550`).

---

## 5. Cortes Rápidos para TikTok / Reels / Shorts (Buffer de Repetição)

1. Em **Configurações → Saída → Buffer de Repetição**, marque **Ativar Buffer de Repetição**.
2. Defina o tempo para **60 segundos** (ou 90s).
3. Antes da live, clique em **Iniciar Buffer de Repetição** no OBS.
4. Sempre que acontecer uma jogada absurda ou momento engraçado, o operador aperta **Salvar Corte (Replay)** direto no nosso Painel de Direção — o OBS salva os últimos 60 segundos em vídeo instantaneamente!

---

## 6. Faixa VOD da Twitch (Tocar música sem mutar a gravação)

1. Em **Configurações → Saída → Transmissão**, marque **Faixa VOD da Twitch** e escolha a **Faixa 2**.
2. Adicione a fonte **Captura de Áudio de Aplicativo** no OBS apontando para o seu player de música (ex: Spotify).
3. Nas **Propriedades de Áudio Avançadas** do OBS:
   - Microfone + Jogo: marque **Faixa 1 e Faixa 2**.
   - Música: marque **apenas Faixa 1** (desmarque a Faixa 2).
Assim a música toca ao vivo, mas não fica gravada no VOD da Twitch! (Para o YouTube, prefira playlists livres de direitos autorais como **StreamBeats / Harris Heller** ou **YouTube Audio Library**).
