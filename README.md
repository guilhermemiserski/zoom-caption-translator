<div align="center">

# 🌐 Zoom Caption Translator

**Extensão Chrome que lê as legendas (closed captions) do Zoom web e mostra a tradução em tempo real num overlay flutuante.**

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension_MV3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![WXT](https://img.shields.io/badge/WXT-framework-67D55E?style=flat-square)
![Chrome Translator API](https://img.shields.io/badge/Chrome_AI-Translator_API-34A853?style=flat-square&logo=google&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-opcional-412991?style=flat-square&logo=openai&logoColor=white)

</div>

---

## ✨ Como funciona

- 👀 Um `MutationObserver` acompanha as legendas que o Zoom renderiza na página.
- 🔁 Cada frase nova é traduzida e exibida num **overlay arrastável** por cima da reunião.
- 🆓 Por padrão usa o **tradutor embutido do Chrome** (on-device, sem chave, grátis).
- ✨ Opcionalmente, troque para **OpenAI** nas opções para traduções mais naturais.

## 🚀 Instalação

```bash
npm install
npm run build
```

1. Abra `chrome://extensions`, ative **Developer mode** e clique **Load unpacked** na pasta `.output/chrome-mv3`.
2. O motor padrão é o tradutor grátis do Chrome (Chrome 138+). A primeira tradução pode baixar o modelo de idioma.
3. Para usar OpenAI, abra as opções da extensão, escolha OpenAI e cole a chave.
4. Entre na reunião pelo navegador (**Join from browser**), ligue **Captions / Live Transcript** e acompanhe o overlay.

> Recarregue a aba do Zoom depois de instalar ou trocar o motor de tradução.

Desenvolvimento com hot reload:

```bash
npm run dev
```

## 📋 Requisitos

- Zoom **web** no Chrome (não o app desktop)
- Legendas visíveis na reunião
- Chrome 138+ para a tradução grátis, ou uma chave OpenAI

## 🗂️ Estrutura

```
entrypoints/   content script do Zoom, background, popup e opções (WXT)
lib/           caption-observer, overlay arrastável, motores (Chrome Translator / OpenAI)
```

---

<div align="center">Feito por <a href="https://guilhermemiserski.github.io/">Guilherme Miserski</a></div>
