/* src/js/modules/media-viewer.js */

class MediaViewer {
  constructor() {
    this.dialog = document.getElementById('media-dialog');
    this.title = document.getElementById('dialog-title');
    this.content = document.getElementById('dialog-content');
    this.btnClose = document.getElementById('btn-close-dialog');
    this.btnMinimize = document.getElementById('btn-minimize-dialog');

    this.btnPdf = document.getElementById('btn-pdf');
    this.btnVideo = document.getElementById('btn-video');

    this.currentPdfUrl = null;
    this.currentVideoUrl = null;
    this.activeMode = null; // 'pdf' | 'video' | null

    this._pdfjsPromise = null;
    this._pdfLoadId = 0;

    this.pdfState = {
      url: null,
      fileName: '',
      doc: null,
      pageNum: 1,
      totalPages: 0,
      scale: 1.25,
      fitWidth: true,
      renderTask: null,
      panel: null,
      titleText: ''
    };

    this.videoState = {
      url: null,
      fileName: '',
      panel: null,
      videoEl: null,
      titleText: ''
    };

    this.bindEvents();
  }

  t(key, fallback) {
    if (window.I18n) {
      const val = window.I18n.t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  }

  bindEvents() {
    if (this.btnClose) {
      this.btnClose.addEventListener('click', () => {
        this.closeAndClear();
      });
    }

    if (this.btnMinimize) {
      this.btnMinimize.addEventListener('click', () => {
        this.dialog.close();
      });
    }

    // Pausa o video automaticamente se o modal for minimizado/fechado (inclusive via Esc)
    this.dialog.addEventListener('close', () => {
      this.pauseVideo();
    });

    // Botao de Video na Toolbar
    this.btnVideo.addEventListener('click', () => {
      if (this.dialog.open && this.activeMode === 'video') {
        this.dialog.close();
        return;
      }

      if (this.videoState.panel) {
        this.activatePanel('video', this.videoState.panel, this.videoState.titleText);
      } else {
        this.showVideoMenu();
      }
    });

    // Botao de PDF na Toolbar
    this.btnPdf.addEventListener('click', () => {
      if (this.dialog.open && this.activeMode === 'pdf') {
        this.dialog.close();
        return;
      }

      if (this.pdfState.panel) {
        this.activatePanel('pdf', this.pdfState.panel, this.pdfState.titleText);
      } else {
        this.showPdfMenu();
      }
    });
  }

  activatePanel(mode, panel, titleText) {
    if (mode !== 'video') {
      this.pauseVideo();
    }
    this.activeMode = mode;
    this.content.replaceChildren(panel);
    this.title.textContent = titleText || this.t('media_title', 'Visualizador');
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  pauseVideo() {
    if (this.videoState.videoEl && !this.videoState.videoEl.paused) {
      this.videoState.videoEl.pause();
    }
  }

  createHiddenFileInput(accept, onFileSelected) {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = accept;
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        onFileSelected(file);
      }
      fileInput.value = '';
    });
    return fileInput;
  }

  // ==================== VIDEO ====================

  showVideoMenu() {
    this.pauseVideo();
    this.activeMode = 'video';
    this.title.textContent = this.t('video_title', 'Reprodutor de Vídeo');

    const wrapper = document.createElement('div');
    wrapper.className = 'media-menu-container';

    const heading = document.createElement('h2');
    heading.textContent = this.t('video_heading', 'Reprodutor Multimídia');

    const desc = document.createElement('p');
    desc.textContent = this.t('video_desc', 'Escolha um arquivo de vídeo do seu computador ou dispositivo para assistir.');

    const btnOpen = document.createElement('button');
    btnOpen.id = 'btn-trigger-video';
    btnOpen.className = 'media-primary-btn';
    btnOpen.type = 'button';
    btnOpen.textContent = this.t('video_btn_open', '📁 Escolher Arquivo de Vídeo');

    const fileInput = this.createHiddenFileInput(
      'video/*,.mp4,.webm,.ogg,.mov,.m4v,.mkv',
      (file) => this.loadLocalVideo(file)
    );

    btnOpen.addEventListener('click', () => fileInput.click());

    wrapper.append(heading, desc, btnOpen, fileInput);
    this.content.replaceChildren(wrapper);

    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  inferVideoMimeType(file) {
    if (file.type) return file.type;
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.mp4') || name.endsWith('.m4v')) return 'video/mp4';
    if (name.endsWith('.webm')) return 'video/webm';
    if (name.endsWith('.ogg') || name.endsWith('.ogv')) return 'video/ogg';
    if (name.endsWith('.mov')) return 'video/quicktime';
    return 'video/mp4';
  }

  cleanupVideoState() {
    if (this.videoState.videoEl) {
      this.videoState.videoEl.pause();
      this.videoState.videoEl.removeAttribute('src');
      this.videoState.videoEl.load();
      this.videoState.videoEl = null;
    }
    if (this.videoState.url && this.videoState.url.startsWith('blob:')) {
      URL.revokeObjectURL(this.videoState.url);
    }
    this.videoState.url = null;
    this.videoState.fileName = '';
    this.videoState.panel = null;
    this.videoState.titleText = '';
    this.currentVideoUrl = null;
    if (this.btnVideo) {
      this.btnVideo.classList.remove('has-video');
    }
  }

  loadLocalVideo(file) {
    this.cleanupVideoState();

    if (!file || file.size === 0) {
      this.showVideoMenu();
      return;
    }

    const mimeType = this.inferVideoMimeType(file);
    const videoBlob = file.type ? file : new Blob([file], { type: mimeType });
    const blobUrl = URL.createObjectURL(videoBlob);

    this.currentVideoUrl = blobUrl;
    this.videoState.url = blobUrl;
    this.videoState.fileName = file.name;
    this.videoState.titleText = `${this.t('video_watching', 'Assistindo: ')}${file.name}`;

    const panel = document.createElement('div');
    panel.className = 'media-viewer-panel';

    // Barra superior de controles rapidos
    const bar = document.createElement('div');
    bar.className = 'media-viewer-bar';

    const fileLabel = document.createElement('span');
    fileLabel.className = 'media-file-label';
    fileLabel.textContent = file.name;

    const btnChange = document.createElement('button');
    btnChange.type = 'button';
    btnChange.className = 'media-bar-btn';
    btnChange.textContent = this.t('media_change_file', '📂 Trocar Arquivo');

    const changeInput = this.createHiddenFileInput(
      'video/*,.mp4,.webm,.ogg,.mov,.m4v,.mkv',
      (nextFile) => this.loadLocalVideo(nextFile)
    );
    btnChange.addEventListener('click', () => changeInput.click());

    bar.append(fileLabel, btnChange, changeInput);

    // Area do player
    const viewport = document.createElement('div');
    viewport.className = 'video-viewport';

    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = blobUrl;

    const statusMsg = document.createElement('div');
    statusMsg.className = 'media-status-banner hidden';

    video.addEventListener('error', () => {
      const code = video.error ? video.error.code : 0;
      const baseErr = this.t(
        'video_error',
        'Não foi possível reproduzir este arquivo de vídeo. Verifique se o formato ou codec é suportado (recomendado: MP4 H.264/AAC ou WebM).'
      );
      statusMsg.textContent = code ? `${baseErr} (Código: ${code})` : baseErr;
      statusMsg.className = 'media-status-banner error';
    });

    video.addEventListener('loadeddata', () => {
      if (statusMsg.classList.contains('hint')) {
        statusMsg.className = 'media-status-banner hidden';
      }
    });

    viewport.append(video, statusMsg);
    panel.append(bar, viewport);

    this.videoState.panel = panel;
    this.videoState.videoEl = video;

    if (this.btnVideo) {
      this.btnVideo.classList.add('has-video');
    }

    this.activatePanel('video', panel, this.videoState.titleText);

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        statusMsg.textContent = this.t('video_autoplay_hint', 'Clique em reproduzir (▶) para iniciar o vídeo.');
        statusMsg.className = 'media-status-banner hint';
      });
    }
  }

  // ==================== PDF ====================

  async getPdfJs() {
    if (!this._pdfjsPromise) {
      this._pdfjsPromise = import('../libs/pdf.min.js').then((pdfjsLib) => {
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../libs/pdf.worker.min.js', import.meta.url).href;
        return pdfjsLib;
      });
    }
    return this._pdfjsPromise;
  }

  showPdfMenu() {
    this.pauseVideo();
    this.activeMode = 'pdf';
    this.title.textContent = this.t('media_read_file', 'Leitura de Arquivo');

    const wrapper = document.createElement('div');
    wrapper.className = 'media-menu-container';

    const heading = document.createElement('h2');
    heading.textContent = this.t('media_read_file', 'Leitura de Arquivo');

    const desc = document.createElement('p');
    desc.textContent = this.t('media_desc', 'Abra um arquivo PDF do seu computador para ser lido no motor nativo offline.');

    const btnOpen = document.createElement('button');
    btnOpen.id = 'btn-trigger-file';
    btnOpen.className = 'media-primary-btn';
    btnOpen.type = 'button';
    btnOpen.textContent = this.t('media_btn_open', '📁 Escolher Arquivo PDF');

    const fileInput = this.createHiddenFileInput(
      'application/pdf,.pdf',
      (file) => this.loadLocalPdf(file)
    );

    btnOpen.addEventListener('click', () => fileInput.click());

    wrapper.append(heading, desc, btnOpen, fileInput);
    this.content.replaceChildren(wrapper);

    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  cleanupPdfState() {
    this._pdfLoadId += 1;
    if (this.pdfState.renderTask) {
      try {
        this.pdfState.renderTask.cancel();
      } catch (_) {
        // Ignora erro de cancelamento
      }
      this.pdfState.renderTask = null;
    }
    if (this.pdfState.doc) {
      try {
        this.pdfState.doc.destroy();
      } catch (_) {
        // Ignora erro ao destruir documento
      }
      this.pdfState.doc = null;
    }
    if (this.pdfState.url && this.pdfState.url.startsWith('blob:')) {
      URL.revokeObjectURL(this.pdfState.url);
    }
    this.pdfState.url = null;
    this.pdfState.fileName = '';
    this.pdfState.pageNum = 1;
    this.pdfState.totalPages = 0;
    this.pdfState.scale = 1.25;
    this.pdfState.fitWidth = true;
    this.pdfState.panel = null;
    this.pdfState.titleText = '';
    this.currentPdfUrl = null;
    if (this.btnPdf) {
      this.btnPdf.classList.remove('has-pdf');
    }
  }

  async loadLocalPdf(file) {
    this.cleanupPdfState();
    const loadId = this._pdfLoadId;

    if (!file || file.size === 0) {
      this.showPdfMenu();
      return;
    }

    const pdfBlob = file.type === 'application/pdf'
      ? file
      : new Blob([file], { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(pdfBlob);

    this.currentPdfUrl = blobUrl;
    this.pdfState.url = blobUrl;
    this.pdfState.fileName = file.name;
    this.pdfState.titleText = `${this.t('media_reading', 'Lendo: ')}${file.name}`;

    const panel = document.createElement('div');
    panel.className = 'media-viewer-panel';

    // Barra de controles do PDF
    const bar = document.createElement('div');
    bar.className = 'media-viewer-bar';

    const navGroup = document.createElement('div');
    navGroup.className = 'media-bar-group';

    const btnPrev = document.createElement('button');
    btnPrev.type = 'button';
    btnPrev.className = 'media-bar-btn';
    btnPrev.textContent = '◀';
    btnPrev.title = this.t('pdf_prev', 'Anterior');

    const pageInfo = document.createElement('span');
    pageInfo.className = 'media-page-info';
    pageInfo.textContent = '1 / 1';

    const btnNext = document.createElement('button');
    btnNext.type = 'button';
    btnNext.className = 'media-bar-btn';
    btnNext.textContent = '▶';
    btnNext.title = this.t('pdf_next', 'Próxima');

    navGroup.append(btnPrev, pageInfo, btnNext);

    const zoomGroup = document.createElement('div');
    zoomGroup.className = 'media-bar-group';

    const btnZoomOut = document.createElement('button');
    btnZoomOut.type = 'button';
    btnZoomOut.className = 'media-bar-btn';
    btnZoomOut.textContent = '➖';

    const zoomInfo = document.createElement('span');
    zoomInfo.className = 'media-page-info';
    zoomInfo.textContent = '100%';

    const btnZoomIn = document.createElement('button');
    btnZoomIn.type = 'button';
    btnZoomIn.className = 'media-bar-btn';
    btnZoomIn.textContent = '➕';

    const btnFit = document.createElement('button');
    btnFit.type = 'button';
    btnFit.className = 'media-bar-btn';
    btnFit.textContent = this.t('pdf_fit', 'Ajustar');

    zoomGroup.append(btnZoomOut, zoomInfo, btnZoomIn, btnFit);

    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'media-bar-group';

    const btnChange = document.createElement('button');
    btnChange.type = 'button';
    btnChange.className = 'media-bar-btn';
    btnChange.textContent = this.t('media_change_file', '📂 Trocar Arquivo');

    const changeInput = this.createHiddenFileInput(
      'application/pdf,.pdf',
      (nextFile) => this.loadLocalPdf(nextFile)
    );
    btnChange.addEventListener('click', () => changeInput.click());

    const linkExternal = document.createElement('a');
    linkExternal.className = 'media-bar-btn media-bar-link';
    linkExternal.href = blobUrl;
    linkExternal.target = '_blank';
    linkExternal.rel = 'noopener noreferrer';
    linkExternal.textContent = this.t('media_open_external', '↗ Abrir / Baixar');

    actionsGroup.append(btnChange, changeInput, linkExternal);
    bar.append(navGroup, zoomGroup, actionsGroup);

    const viewport = document.createElement('div');
    viewport.className = 'pdf-viewport';

    const statusBanner = document.createElement('div');
    statusBanner.className = 'media-status-banner hint';
    statusBanner.textContent = this.t('pdf_loading', 'Carregando PDF...');

    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-render-canvas hidden';

    viewport.append(statusBanner, canvas);
    panel.append(bar, viewport);

    this.pdfState.panel = panel;

    if (this.btnPdf) {
      this.btnPdf.classList.add('has-pdf');
    }

    this.activatePanel('pdf', panel, this.pdfState.titleText);

    const updateControls = () => {
      pageInfo.textContent = `${this.pdfState.pageNum} / ${this.pdfState.totalPages || 1}`;
      btnPrev.disabled = this.pdfState.pageNum <= 1;
      btnNext.disabled = this.pdfState.pageNum >= this.pdfState.totalPages;
      zoomInfo.textContent = `${Math.round(this.pdfState.scale * 100)}%`;
    };

    const renderCurrentPage = async () => {
      if (!this.pdfState.doc || loadId !== this._pdfLoadId) return;

      if (this.pdfState.renderTask) {
        try {
          this.pdfState.renderTask.cancel();
        } catch (_) {
          // Ignora cancelamento anterior
        }
        this.pdfState.renderTask = null;
      }

      try {
        const page = await this.pdfState.doc.getPage(this.pdfState.pageNum);
        if (loadId !== this._pdfLoadId) return;

        if (this.pdfState.fitWidth) {
          const baseViewport = page.getViewport({ scale: 1 });
          const availableWidth = Math.max(viewport.clientWidth - 24, 280);
          this.pdfState.scale = Math.min(Math.max(availableWidth / baseViewport.width, 0.5), 2.5);
        }

        const cssViewport = page.getViewport({ scale: this.pdfState.scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: this.pdfState.scale * dpr });

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const ctx = canvas.getContext('2d');
        const renderTask = page.render({
          canvasContext: ctx,
          viewport: renderViewport
        });

        this.pdfState.renderTask = renderTask;
        await renderTask.promise;

        if (loadId !== this._pdfLoadId) return;
        this.pdfState.renderTask = null;
        canvas.classList.remove('hidden');
        statusBanner.className = 'media-status-banner hidden';
        viewport.scrollTop = 0;
        updateControls();
      } catch (err) {
        if (err && err.name === 'RenderingCancelledException') return;
        console.error('Erro ao renderizar página do PDF:', err);
        statusBanner.textContent = this.t(
          'pdf_error',
          'Não foi possível renderizar o PDF internamente. Tente abrir em nova aba ou baixar o arquivo.'
        );
        statusBanner.className = 'media-status-banner error';
      }
    };

    btnPrev.addEventListener('click', () => {
      if (this.pdfState.pageNum > 1) {
        this.pdfState.pageNum -= 1;
        updateControls();
        renderCurrentPage();
      }
    });

    btnNext.addEventListener('click', () => {
      if (this.pdfState.pageNum < this.pdfState.totalPages) {
        this.pdfState.pageNum += 1;
        updateControls();
        renderCurrentPage();
      }
    });

    btnZoomOut.addEventListener('click', () => {
      this.pdfState.fitWidth = false;
      this.pdfState.scale = Math.max(0.5, Number((this.pdfState.scale - 0.2).toFixed(2)));
      updateControls();
      renderCurrentPage();
    });

    btnZoomIn.addEventListener('click', () => {
      this.pdfState.fitWidth = false;
      this.pdfState.scale = Math.min(3.0, Number((this.pdfState.scale + 0.2).toFixed(2)));
      updateControls();
      renderCurrentPage();
    });

    btnFit.addEventListener('click', () => {
      this.pdfState.fitWidth = true;
      renderCurrentPage();
    });

    try {
      const [pdfjsLib, buffer] = await Promise.all([
        this.getPdfJs(),
        file.arrayBuffer()
      ]);

      if (loadId !== this._pdfLoadId) return;

      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        isEvalSupported: false
      });

      const pdfDoc = await loadingTask.promise;
      if (loadId !== this._pdfLoadId) {
        pdfDoc.destroy();
        return;
      }

      this.pdfState.doc = pdfDoc;
      this.pdfState.totalPages = pdfDoc.numPages;
      this.pdfState.pageNum = 1;
      updateControls();
      await renderCurrentPage();
    } catch (err) {
      if (loadId !== this._pdfLoadId) return;
      console.error('Falha ao carregar PDF via PDF.js, ativando fallback:', err);

      if (err && err.name === 'InvalidPDFException') {
        statusBanner.textContent = this.t(
          'pdf_invalid',
          'O arquivo selecionado não parece ser um PDF válido ou está corrompido.'
        );
        statusBanner.className = 'media-status-banner error';
        return;
      }

      // Fallback nativo via iframe caso PDF.js falhe em carregar
      navGroup.style.display = 'none';
      zoomGroup.style.display = 'none';
      statusBanner.className = 'media-status-banner hidden';
      canvas.remove();

      const iframe = document.createElement('iframe');
      iframe.src = blobUrl;
      iframe.className = 'pdf-fallback-iframe';
      iframe.title = file.name;
      viewport.appendChild(iframe);
    }
  }

  closeAndClear() {
    this.dialog.close();
    this.content.replaceChildren();
    this.activeMode = null;
    this.cleanupPdfState();
    this.cleanupVideoState();
  }
}

export { MediaViewer };
