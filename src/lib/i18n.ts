import { createContext, useContext } from 'react';
import type { Phase } from '../hooks/useRealDownload';
import type { Mode, PresetId } from './ytdlp';

export type Lang = 'ua' | 'en' | 'ru';

export const LANG_STORAGE_KEY = 'ytdlp.lang';

export interface Translations {
  modes: Record<Mode, string>;
  window: {
    minimize: string;
    maximize: string;
    restore: string;
    close: string;
  };
  hero: {
    title: string;
    subtitle: string;
  };
  omnibar: {
    placeholder: Record<Mode, string>;
    dropHint: string;
    selectTxt: string;
    paste: string;
    pasteTitle: string;
    pasteNewUrlTitle: (url: string) => string;
    analyzing: string;
    downloadCover: string;
    coverSaved: string;
    tracksCount: (n: number) => string;
    linksCount: (n: number) => string;
    playlistBadge: (n: number) => string;
    viewsCount: (v: string) => string;
    batchTitle: (name: string, count: number) => string;
  };
  config: {
    streamTypeLabel: string;
    streamOptions: {
      av: string;
      video: string;
      audio: string;
    };
    containerLabel: string;
    qualityLabel: string;
    presetSub: Record<PresetId, string>;
    chips: {
      turbo: string;
      sponsorBlock: string;
      embedMeta: string;
      proxy: string;
    };
    proxyModal: {
      title: string;
      disable: string;
      ok: string;
    };
    folder: {
      label: string;
      defaultName: string;
      change: string;
      openTitle: string;
    };
  };
  progress: {
    titleLabel: string;
    inQueue: (n: number) => string;
    noActiveDownloads: string;
    phases: Record<Phase, string>;
    stats: {
      speed: string;
      eta: string;
      volume: string;
      calculating: string;
    };
    buttons: {
      download: string;
      downloadAgain: string;
      cancel: string;
      openFolderTitle: string;
    };
    translateStage: (stage: string | null) => string | null;
  };
}

export const DICTIONARY: Record<Lang, Translations> = {
  ua: {
    modes: {
      single: 'Одне відео',
      playlist: 'Плейлист',
      batch: 'Пакет аудіо',
    },
    window: {
      minimize: 'Згорнути',
      maximize: 'Розгорнути',
      restore: 'Відновити',
      close: 'Закрити',
    },
    hero: {
      title: 'Що завантажуємо сьогодні?',
      subtitle: 'Швидке завантаження відео, плейлистів та аудіо-списків через нативний yt-dlp',
    },
    omnibar: {
      placeholder: {
        single: 'Вставте посилання на відео — YouTube, Vimeo, SoundCloud, X, Twitch…',
        playlist: 'Вставте посилання на плейлист, альбом або канал YouTube…',
        batch: 'Оберіть .txt файл зі списком посилань, перетягніть його сюди або вставте URL альбому…',
      },
      dropHint: 'Відпустіть посилання або .txt файл зі списком для імпорту',
      selectTxt: 'Обрати .txt',
      paste: 'Вставити',
      pasteTitle: 'Вставити з буфера обміну',
      pasteNewUrlTitle: (u) => `У буфері нове посилання: ${u}`,
      analyzing: 'Отримую метадані через yt-dlp…',
      downloadCover: 'Завантажити обкладинку',
      coverSaved: 'Збережено',
      tracksCount: (n) => `${n} треків`,
      linksCount: (n) => `${n} посилань`,
      playlistBadge: (n) => `Плейлист · ${n} відео`,
      viewsCount: (v) => `${v} переглядів`,
      batchTitle: (name, count) => `Пакетне завантаження: ${name} (${count} посилань)`,
    },
    config: {
      streamTypeLabel: 'Тип потоку',
      streamOptions: {
        av: 'Відео + Аудіо',
        video: 'Тільки відео',
        audio: 'Тільки аудіо',
      },
      containerLabel: 'Контейнер',
      qualityLabel: 'Якість',
      presetSub: {
        '2160p': '4K Ultra HD',
        '1440p': 'Quad HD',
        '1080p60': 'Full HD · 60 fps',
        mp3: 'CBR 320 кбіт/с',
        flac: 'Без втрат (Lossless)',
        opus: 'Оригінальний потік',
      },
      chips: {
        turbo: 'Турбо 8 потоків',
        sponsorBlock: 'SponsorBlock',
        embedMeta: 'Обкладинка й теги',
        proxy: 'Проксі',
      },
      proxyModal: {
        title: 'SOCKS5 / HTTP Проксі',
        disable: 'Вимкнути',
        ok: 'ОК',
      },
      folder: {
        label: 'Папка:',
        defaultName: 'Системна папка Завантаження',
        change: 'Змінити',
        openTitle: 'Відкрити папку в Провіднику',
      },
    },
    progress: {
      titleLabel: 'Поточне завантаження',
      inQueue: (n) => `${n} у черзі`,
      noActiveDownloads: 'Немає активних завантажень',
      phases: {
        idle: 'Очікування',
        probing: 'Ініціалізація',
        downloading: 'Завантаження',
        merging: 'Склейка FFmpeg',
        done: 'Готово',
        cancelled: 'Скасовано',
        error: 'Помилка',
      },
      stats: {
        speed: 'Швидкість',
        eta: 'Залишилось',
        volume: 'Обсяг',
        calculating: 'Розрахунок…',
      },
      buttons: {
        download: 'Завантажити',
        downloadAgain: 'Завантажити знову',
        cancel: 'Скасувати',
        openFolderTitle: 'Показати завантажений файл у папці',
      },
      translateStage: (stage) => {
        if (!stage) return null;
        if (stage.includes('Поток 1')) return 'Потік 1 (Відео/Осн.)';
        if (stage.includes('Поток 2')) return 'Потік 2 (Аудіо)';
        if (stage.includes('Склейка')) return 'Склейка FFmpeg';
        return stage;
      },
    },
  },

  en: {
    modes: {
      single: 'Single URL',
      playlist: 'Playlist',
      batch: 'Audio Batch',
    },
    window: {
      minimize: 'Minimize',
      maximize: 'Maximize',
      restore: 'Restore',
      close: 'Close',
    },
    hero: {
      title: 'What are we downloading today?',
      subtitle: 'Fast video, playlist, and audio batch downloading powered by native yt-dlp',
    },
    omnibar: {
      placeholder: {
        single: 'Paste a video link — YouTube, Vimeo, SoundCloud, X, Twitch…',
        playlist: 'Paste a YouTube playlist, album, or channel link…',
        batch: 'Select a .txt file with links, drop it here, or paste an album URL…',
      },
      dropHint: 'Drop a link or .txt batch file here to import',
      selectTxt: 'Select .txt',
      paste: 'Paste',
      pasteTitle: 'Paste from clipboard',
      pasteNewUrlTitle: (u) => `New link in clipboard: ${u}`,
      analyzing: 'Extracting metadata via yt-dlp…',
      downloadCover: 'Download cover',
      coverSaved: 'Saved',
      tracksCount: (n) => `${n} tracks`,
      linksCount: (n) => `${n} links`,
      playlistBadge: (n) => `Playlist · ${n} videos`,
      viewsCount: (v) => `${v} views`,
      batchTitle: (name, count) => `Batch download: ${name} (${count} links)`,
    },
    config: {
      streamTypeLabel: 'Stream Type',
      streamOptions: {
        av: 'Video + Audio',
        video: 'Video Only',
        audio: 'Audio Only',
      },
      containerLabel: 'Container',
      qualityLabel: 'Quality',
      presetSub: {
        '2160p': '4K Ultra HD',
        '1440p': 'Quad HD',
        '1080p60': 'Full HD · 60 fps',
        mp3: 'CBR 320 kbps',
        flac: 'Lossless',
        opus: 'Native stream',
      },
      chips: {
        turbo: 'Turbo 8 threads',
        sponsorBlock: 'SponsorBlock',
        embedMeta: 'Cover & tags',
        proxy: 'Proxy',
      },
      proxyModal: {
        title: 'SOCKS5 / HTTP Proxy',
        disable: 'Disable',
        ok: 'OK',
      },
      folder: {
        label: 'Folder:',
        defaultName: 'System Downloads folder',
        change: 'Change',
        openTitle: 'Open folder in Explorer',
      },
    },
    progress: {
      titleLabel: 'Current Download',
      inQueue: (n) => `${n} queued`,
      noActiveDownloads: 'No active downloads',
      phases: {
        idle: 'Idle',
        probing: 'Initializing',
        downloading: 'Downloading',
        merging: 'FFmpeg Merge',
        done: 'Completed',
        cancelled: 'Cancelled',
        error: 'Error',
      },
      stats: {
        speed: 'Speed',
        eta: 'Remaining',
        volume: 'Size',
        calculating: 'Calculating…',
      },
      buttons: {
        download: 'Download',
        downloadAgain: 'Download Again',
        cancel: 'Cancel',
        openFolderTitle: 'Show downloaded file in folder',
      },
      translateStage: (stage) => {
        if (!stage) return null;
        if (stage.includes('Поток 1')) return 'Stream 1 (Video/Main)';
        if (stage.includes('Поток 2')) return 'Stream 2 (Audio)';
        if (stage.includes('Склейка')) return 'FFmpeg Merge';
        return stage;
      },
    },
  },

  ru: {
    modes: {
      single: 'Одно видео',
      playlist: 'Плейлист',
      batch: 'Аудио пакет',
    },
    window: {
      minimize: 'Свернуть',
      maximize: 'Развернуть',
      restore: 'Восстановить',
      close: 'Закрыть',
    },
    hero: {
      title: 'Что скачиваем сегодня?',
      subtitle: 'Быстрая загрузка видео, плейлистов и аудио-списков через нативный yt-dlp',
    },
    omnibar: {
      placeholder: {
        single: 'Вставьте ссылку на видео — YouTube, Vimeo, SoundCloud, X, Twitch…',
        playlist: 'Вставьте ссылку на плейлист, альбом или канал YouTube…',
        batch: 'Выберите .txt файл со списком ссылок, перетащите его сюда или вставьте URL альбома…',
      },
      dropHint: 'Отпустите ссылку или .txt файл со списком для импорта',
      selectTxt: 'Выбрать .txt',
      paste: 'Вставить',
      pasteTitle: 'Вставить из буфера обмена',
      pasteNewUrlTitle: (u) => `В буфере новая ссылка: ${u}`,
      analyzing: 'Извлекаю метаданные через yt-dlp…',
      downloadCover: 'Скачать обложку',
      coverSaved: 'Сохранено',
      tracksCount: (n) => `${n} треков`,
      linksCount: (n) => `${n} ссылок`,
      playlistBadge: (n) => `Плейлист · ${n} видео`,
      viewsCount: (v) => `${v} просмотров`,
      batchTitle: (name, count) => `Пакетная загрузка: ${name} (${count} ссылок)`,
    },
    config: {
      streamTypeLabel: 'Тип потока',
      streamOptions: {
        av: 'Видео + Аудио',
        video: 'Только видео',
        audio: 'Только аудио',
      },
      containerLabel: 'Контейнер',
      qualityLabel: 'Качество',
      presetSub: {
        '2160p': '4K Ultra HD',
        '1440p': 'Quad HD',
        '1080p60': 'Full HD · 60 fps',
        mp3: 'CBR 320 кбит/с',
        flac: 'Без потерь (Lossless)',
        opus: 'Оригинальный поток',
      },
      chips: {
        turbo: 'Турбо 8 потоков',
        sponsorBlock: 'SponsorBlock',
        embedMeta: 'Обложка и теги',
        proxy: 'Прокси',
      },
      proxyModal: {
        title: 'SOCKS5 / HTTP Прокси',
        disable: 'Отключить',
        ok: 'ОК',
      },
      folder: {
        label: 'Папка:',
        defaultName: 'Системная папка Загрузки',
        change: 'Изменить',
        openTitle: 'Открыть папку в Проводнике',
      },
    },
    progress: {
      titleLabel: 'Текущая загрузка',
      inQueue: (n) => `${n} в очереди`,
      noActiveDownloads: 'Нет активных загрузок',
      phases: {
        idle: 'Ожидание',
        probing: 'Инициализация',
        downloading: 'Загрузка',
        merging: 'Склейка FFmpeg',
        done: 'Готово',
        cancelled: 'Отменено',
        error: 'Ошибка',
      },
      stats: {
        speed: 'Скорость',
        eta: 'Осталось',
        volume: 'Объём',
        calculating: 'Расчёт…',
      },
      buttons: {
        download: 'Скачать',
        downloadAgain: 'Скачать снова',
        cancel: 'Отменить',
        openFolderTitle: 'Показать скачанный файл в папке',
      },
      translateStage: (stage) => stage,
    },
  },
};

export interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translations;
}

export const I18nContext = createContext<I18nContextValue>({
  lang: 'ru',
  setLang: () => {},
  t: DICTIONARY.ru,
});

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
