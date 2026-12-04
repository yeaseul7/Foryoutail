'use client';

import CommunityPostEngagement from './CommunityPostEngagement';
import ModalDialog from '@/packages/components/common/ModalDialog';
import Image from 'next/image';
import Link from 'next/link';
import { type ChangeEvent, type FormEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { FaChevronRight, FaImage, FaMagnifyingGlass, FaXmark } from 'react-icons/fa6';
import { MdArrowDropDown } from 'react-icons/md';
import { useLanguage } from '@/lib/i18n/language';
import type { CommunityFeedPage, CommunityFeedPost, CommunitySort } from '@/lib/server/community-posts';
import { useAuth } from '@/lib/supabase/auth';
import { loadSupabaseBrowserConfig, supabase } from '@/lib/supabase/client';
import { formatCommunityPostDate } from '@/packages/utils/communityDate';

function CommunityCard({ post }: { post: CommunityFeedPost }) {
  const { isEnglish, t } = useLanguage();
  const date = formatCommunityPostDate(post.createdAt, isEnglish ? 'en-US' : 'ko-KR');
  const authorName = post.authorName || t('익명', 'Anonymous');

  return (
    <article className="overflow-hidden rounded-3xl border border-[#eadfd7] bg-white shadow-[0_5px_18px_rgba(51,45,42,0.07)]">
      <Link href={`/community/${post.slug}`} className="block transition hover:bg-[#fffdfb]" aria-label={post.title}>
      <div className="px-5 pb-4 pt-5 sm:px-7 sm:pt-7">
        <div className="flex min-w-0 items-center gap-2">
          <div className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-[10px] font-extrabold text-primary1">
            {post.authorImageUrl ? (
              <Image src={post.authorImageUrl} alt="" fill sizes="28px" className="object-cover" />
            ) : authorName.slice(0, 1).toUpperCase()}
          </div>
          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="truncate font-bold text-[#332d2a]">{authorName}</span>
            {post.topic && (
              <>
                <FaChevronRight className="shrink-0 text-[9px] text-[#b1a8a2]" aria-hidden />
                <span className="max-w-[40%] truncate font-bold text-primary1">{post.topic}</span>
              </>
            )}
            <span className="shrink-0 text-[#9a918b]" aria-hidden>·</span>
            <time dateTime={post.createdAt} className="shrink-0 text-[#9a918b]">{date}</time>
          </div>
        </div>
        <h2 className="mt-1 text-base font-bold leading-6 text-[#332d2a] sm:text-lg">{post.title}</h2>
      </div>
      {post.imageUrl && (
        <div className="relative mx-auto aspect-[16/10] w-full max-w-2xl overflow-hidden bg-[#f5f2ef]">
          <Image src={post.imageUrl} alt="" fill sizes="(max-width: 768px) 100vw, 720px" className="scale-110 object-cover blur-2xl" aria-hidden />
          <div className="absolute inset-0 bg-black/15" aria-hidden />
          <Image src={post.imageUrl} alt="" fill sizes="(max-width: 768px) 100vw, 720px" className="z-10 object-contain" />
        </div>
      )}
      </Link>
      <CommunityPostEngagement post={post} inFeed />
    </article>
  );
}

type ComposerImage = {
  id: string;
  file: File;
  preview: string;
};

type CropRect = { x: number; y: number; width: number; height: number };
type ImageLayout = { left: number; top: number; width: number; height: number; naturalWidth: number; naturalHeight: number };

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_UPLOAD_EDGE = 960;
const UPLOAD_JPEG_QUALITY = 0.72;
const CROP_RATIOS = [
  { label: '원본', englishLabel: 'Original', value: 0 },
  { label: '1:1', englishLabel: '1:1', value: 1 },
  { label: '4:3', englishLabel: '4:3', value: 4 / 3 },
  { label: '3:4', englishLabel: '3:4', value: 3 / 4 },
  { label: '16:9', englishLabel: '16:9', value: 16 / 9 },
];

function loadBrowserImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Unsupported image')); };
    image.src = url;
  });
}

async function optimizeImageFile(file: File): Promise<File> {
  const image = await loadBrowserImage(file);
  const scale = Math.min(1, MAX_UPLOAD_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', UPLOAD_JPEG_QUALITY));
  if (!blob) throw new Error('Image processing failed');
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
}

function ImageEditor({ item, onCancel, onApply }: { item: ComposerImage; onCancel: () => void; onApply: (file: File) => void }) {
  const { isEnglish, t } = useLanguage();
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; start: CropRect; handle: string | null } | null>(null);
  const [ratio, setRatio] = useState(0);
  const [layout, setLayout] = useState<ImageLayout | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, width: 0, height: 0 });
  const [saving, setSaving] = useState(false);

  const layoutCrop = useCallback((requestedRatio = ratio) => {
    const stage = stageRef.current;
    const image = imageRef.current;
    if (!stage || !image?.naturalWidth || !image.naturalHeight) return;
    const scale = Math.min(stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight);
    const nextLayout = {
      width: image.naturalWidth * scale,
      height: image.naturalHeight * scale,
      left: (stage.clientWidth - image.naturalWidth * scale) / 2,
      top: (stage.clientHeight - image.naturalHeight * scale) / 2,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
    };
    const cropRatio = requestedRatio || image.naturalWidth / image.naturalHeight;
    const width = nextLayout.width / nextLayout.height >= cropRatio ? nextLayout.height * cropRatio : nextLayout.width;
    const height = width / cropRatio;
    setLayout(nextLayout);
    setCrop({ x: nextLayout.left + (nextLayout.width - width) / 2, y: nextLayout.top + (nextLayout.height - height) / 2, width, height });
  }, [ratio]);

  useEffect(() => {
    const resize = () => layoutCrop();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [layoutCrop]);

  const moveCrop = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !layout) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const cropRatio = ratio || layout.naturalWidth / layout.naturalHeight;
    if (!drag.handle) {
      setCrop({ ...drag.start, x: Math.min(layout.left + layout.width - drag.start.width, Math.max(layout.left, drag.start.x + dx)), y: Math.min(layout.top + layout.height - drag.start.height, Math.max(layout.top, drag.start.y + dy)) });
      return;
    }
    const left = drag.handle.endsWith('left');
    const top = drag.handle.startsWith('top');
    const anchorX = left ? drag.start.x + drag.start.width : drag.start.x;
    const anchorY = top ? drag.start.y + drag.start.height : drag.start.y;
    const widthFromX = left ? drag.start.width - dx : drag.start.width + dx;
    const widthFromY = (top ? drag.start.height - dy : drag.start.height + dy) * cropRatio;
    const maxWidthX = left ? anchorX - layout.left : layout.left + layout.width - anchorX;
    const maxWidthY = (top ? anchorY - layout.top : layout.top + layout.height - anchorY) * cropRatio;
    const width = Math.min(maxWidthX, maxWidthY, Math.max(48, Math.abs(dx) >= Math.abs(dy) ? widthFromX : widthFromY));
    const height = width / cropRatio;
    setCrop({ x: left ? anchorX - width : anchorX, y: top ? anchorY - height : anchorY, width, height });
  };

  const apply = async () => {
    const image = imageRef.current;
    if (!image || !layout || !crop.width) return;
    setSaving(true);
    try {
      const cropRatio = ratio || layout.naturalWidth / layout.naturalHeight;
      const sourceX = (crop.x - layout.left) / layout.width * layout.naturalWidth;
      const sourceY = (crop.y - layout.top) / layout.height * layout.naturalHeight;
      const sourceWidth = crop.width / layout.width * layout.naturalWidth;
      const sourceHeight = crop.height / layout.height * layout.naturalHeight;
      const canvas = document.createElement('canvas');
      if (cropRatio >= 1) { canvas.width = MAX_UPLOAD_EDGE; canvas.height = Math.round(MAX_UPLOAD_EDGE / cropRatio); }
      else { canvas.height = MAX_UPLOAD_EDGE; canvas.width = Math.round(MAX_UPLOAD_EDGE * cropRatio); }
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable');
      context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', UPLOAD_JPEG_QUALITY));
      if (!blob) throw new Error('Image processing failed');
      onApply(new File([blob], item.file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
    } finally { setSaving(false); }
  };

  return (
    <ModalDialog label={t('사진 편집', 'Edit photo')} className="backdrop:bg-black/65 sm:p-5" onDismiss={saving ? undefined : onCancel}>
      <div className="w-full max-w-[680px] rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-[#332d2a]">{t('사진 자르기 및 편집', 'Crop and edit photo')}</h3>
          <button type="button" disabled={saving} onClick={onCancel} className="rounded-full p-2 hover:bg-[#f5f2ef]" aria-label={t('닫기', 'Close')}><FaXmark /></button>
        </div>
        <div ref={stageRef} className="relative h-[min(52vh,480px)] w-full touch-none overflow-hidden bg-[#252925]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imageRef} src={item.preview} alt={t('자를 사진', 'Photo to crop')} draggable={false} onLoad={() => layoutCrop()} className="absolute block max-w-none select-none" style={layout ? { left: layout.left, top: layout.top, width: layout.width, height: layout.height } : undefined} />
          {layout && <div
            className="absolute z-10 touch-none cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(16,19,17,0.58)]"
            style={{ left: crop.x, top: crop.y, width: crop.width, height: crop.height, background: 'linear-gradient(90deg,transparent 33.1%,rgba(255,255,255,.62) 33.3% 33.7%,transparent 33.9% 66.1%,rgba(255,255,255,.62) 66.3% 66.7%,transparent 66.9%),linear-gradient(transparent 33.1%,rgba(255,255,255,.62) 33.3% 33.7%,transparent 33.9% 66.1%,rgba(255,255,255,.62) 66.3% 66.7%,transparent 66.9%)' }}
            onPointerDown={(event) => { event.preventDefault(); const handle = (event.target as HTMLElement).dataset.cropHandle ?? null; dragRef.current = { startX: event.clientX, startY: event.clientY, start: crop, handle }; event.currentTarget.setPointerCapture(event.pointerId); }}
            onPointerMove={moveCrop}
            onPointerUp={() => { dragRef.current = null; }}
            onPointerCancel={() => { dragRef.current = null; }}
          >
            {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((position) => <span key={position} data-crop-handle={position} className={`absolute h-3.5 w-3.5 border-[3px] border-white bg-primary1 ${position === 'top-left' ? '-left-2 -top-2 cursor-nwse-resize' : position === 'top-right' ? '-right-2 -top-2 cursor-nesw-resize' : position === 'bottom-left' ? '-bottom-2 -left-2 cursor-nesw-resize' : '-bottom-2 -right-2 cursor-nwse-resize'}`} />)}
          </div>}
        </div>
        <div className="mt-4 flex justify-center gap-1.5 overflow-x-auto">
          {CROP_RATIOS.map((option) => <button key={option.label} type="button" onClick={() => { setRatio(option.value); layoutCrop(option.value); }} className={`h-9 min-w-12 rounded-lg border px-2.5 text-[11px] font-extrabold ${ratio === option.value ? 'border-primary1 bg-primary-soft text-primary1' : 'border-[#dfe5e1] text-[#69716b]'}`}>{isEnglish && option.englishLabel ? option.englishLabel : option.label}</button>)}
        </div>
        <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={saving} onClick={onCancel} className="rounded-lg border border-[#dfe5e1] px-4 py-2 text-sm font-bold text-[#817873]">{t('취소', 'Cancel')}</button><button type="button" disabled={saving} onClick={() => void apply()} className="rounded-lg bg-primary1 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? t('적용 중...', 'Applying...') : t('자르기 완료', 'Crop photo')}</button></div>
      </div>
    </ModalDialog>
  );
}

function insertComposerPhotos(
  editor: HTMLDivElement, additions: ComposerImage[], savedRange: Range | null,
  t: (ko: string, en: string) => string,
): Range {
  const range = savedRange && editor.contains(savedRange.commonAncestorContainer) ? savedRange : document.createRange();
  if (range !== savedRange) {
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  for (const item of additions) {
    const figure = document.createElement('figure');
    figure.contentEditable = 'false';
    figure.dataset.attachmentId = item.id;
    figure.className = 'group relative my-3 w-full max-w-sm overflow-hidden rounded-2xl bg-[#f5f2ef]';
    const image = document.createElement('img');
    image.src = item.preview;
    image.alt = t('본문 이미지', 'Post image');
    image.dataset.attachmentId = item.id;
    image.className = 'block h-auto max-h-[480px] w-full object-contain';
    const tools = document.createElement('div');
    tools.className = 'absolute right-2 top-2 flex gap-1';
    const cropButton = document.createElement('button');
    cropButton.type = 'button'; cropButton.dataset.imageAction = 'crop'; cropButton.dataset.imageId = item.id; cropButton.textContent = t('자르기', 'Crop'); cropButton.className = 'rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-primary1 shadow';
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button'; deleteButton.dataset.imageAction = 'delete'; deleteButton.dataset.imageId = item.id; deleteButton.textContent = t('삭제', 'Delete'); deleteButton.className = 'rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-alert shadow';
    tools.append(cropButton, deleteButton);
    figure.append(image, tools);
    range.insertNode(figure);
    range.setStartAfter(figure);
    range.collapse(true);
  }
  const paragraph = document.createElement('p');
  paragraph.append(document.createElement('br'));
  range.insertNode(paragraph);
  range.setStart(paragraph, 0);
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges(); selection?.addRange(range);
  return range.cloneRange();
}

async function uploadCommunityPhotos(images: ComposerImage[], userId: string): Promise<string[]> {
  const bucket = supabase.storage.from('community-images');
  const uploads = await Promise.allSettled(images.map(async (image) => {
    const extension = image.file.type === 'image/png' ? 'png' : 'jpg';
    const path = `${userId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await bucket.upload(path, image.file, { contentType: image.file.type, upsert: false });
    if (uploadError) throw uploadError;
    return path;
  }));
  // 일부 업로드가 실패해도 완료된 파일을 모두 찾아 정리한다.
  const uploadedPaths: string[] = [];
  for (const upload of uploads) {
    if (upload.status === 'fulfilled') uploadedPaths.push(upload.value);
  }
  const failedUpload = uploads.find((upload) => upload.status === 'rejected');
  if (failedUpload) {
    if (uploadedPaths.length) await bucket.remove(uploadedPaths);
    throw failedUpload.reason;
  }
  return uploadedPaths;
}

function CommunityComposer({ onCreated }: { onCreated: (post: CommunityFeedPost) => void }) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [topicSuggestions, setTopicSuggestions] = useState<string[]>([]);
  const [topicSuggestionsOpen, setTopicSuggestionsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [preparingPhotos, setPreparingPhotos] = useState(false);
  const photosBusy = preparingPhotos || submitting;
  const [message, setMessage] = useState('');
  const [images, setImages] = useState<ComposerImage[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentEditorRef = useRef<HTMLDivElement>(null);
  const contentSelectionRef = useRef<Range | null>(null);
  const previewUrls = useRef(new Set<string>());
  const userName = user?.displayName || user?.email?.split('@')[0] || t('사용자', 'User');

  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const createPreview = (file: File) => {
    const url = URL.createObjectURL(file);
    previewUrls.current.add(url);
    return url;
  };

  const releasePreview = (url: string) => {
    if (previewUrls.current.delete(url)) URL.revokeObjectURL(url);
  };

  const openComposer = () => {
    if (!user) {
      setMessage(t('로그인 후 글을 작성할 수 있어요.', 'Log in to create a post.'));
      return;
    }
    setMessage('');
    setOpen(true);
  };

  useEffect(() => {
    const query = topic.trim();
    if (!open || !query) {
      setTopicSuggestions([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!(await loadSupabaseBrowserConfig())) return;
        const { data } = await supabase.from('posts').select('topic').ilike('topic', `%${query}%`).not('topic', 'is', null).limit(20);
        if (!active) return;
        const unique = [...new Set((data ?? []).map((row) => row.topic?.trim()).filter((value): value is string => Boolean(value)))].slice(0, 8);
        setTopicSuggestions(unique);
        setTopicSuggestionsOpen(unique.length > 0);
      })();
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, topic]);

  const rememberContentSelection = () => {
    const selection = window.getSelection();
    if (selection?.rangeCount && contentEditorRef.current?.contains(selection.getRangeAt(0).commonAncestorContainer)) contentSelectionRef.current = selection.getRangeAt(0).cloneRange();
  };

  const selectImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const editor = contentEditorRef.current;
    if (!editor || photosBusy) return;
    const available = MAX_IMAGES - previewUrls.current.size;
    const requested = Array.from(event.target.files ?? []);
    const selected = requested.slice(0, available);
    event.target.value = '';
    if (requested.length > available) setMessage(t('사진은 최대 5장까지 등록할 수 있어요.', 'You can add up to 5 photos.'));
    const valid = selected.filter((file) => file.type.startsWith('image/') && file.size <= MAX_IMAGE_BYTES);
    if (valid.length !== selected.length) setMessage(t('사진은 장당 8MB 이하의 이미지 파일만 등록할 수 있어요.', 'Each photo must be an image up to 8 MB.'));
    const optimized: File[] = [];
    setPreparingPhotos(true);
    try {
      for (const file of valid) {
        try { optimized.push(await optimizeImageFile(file)); }
        catch { setMessage(t('브라우저에서 처리할 수 없는 사진은 제외했어요. JPEG, PNG 또는 WebP로 변환해주세요.', 'Some photos could not be processed. Convert them to JPEG, PNG, or WebP.')); }
      }
    } finally {
      setPreparingPhotos(false);
    }
    if (contentEditorRef.current !== editor) return;
    const additions = optimized.slice(0, MAX_IMAGES - previewUrls.current.size)
      .map((file) => ({ id: crypto.randomUUID(), file, preview: createPreview(file) }));
    setImages((current) => [...current, ...additions]);
    if (additions.length) contentSelectionRef.current = insertComposerPhotos(editor, additions, contentSelectionRef.current, t);
  };

  const removeImage = (id: string) => {
    const target = images.find((image) => image.id === id);
    if (target) releasePreview(target.preview);
    setImages((current) => current.filter((image) => image.id !== id));
  };

  const editingImage = images.find((image) => image.id === editingId);
  const applyCrop = (file: File) => {
    if (!editingImage || !previewUrls.current.has(editingImage.preview)) return;
    const preview = createPreview(file);
    contentEditorRef.current?.querySelector<HTMLImageElement>(`img[data-attachment-id="${editingImage.id}"]`)?.setAttribute('src', preview);
    releasePreview(editingImage.preview);
    setImages((current) => current.map((image) => image.id === editingImage.id ? { ...image, file, preview } : image));
    setEditingId(null);
  };

  const handleContentClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-image-action]');
    if (!button || submitting) return;
    const id = button.dataset.imageId;
    if (!id) return;
    if (button.dataset.imageAction === 'crop') setEditingId(id);
    else { button.closest('figure')?.remove(); removeImage(id); }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || photosBusy) return;
    const normalizedTitle = title.trim();
    const normalizedTopic = topic.trim().replace(/^#+/, '');
    const editor = contentEditorRef.current;
    if (!editor) return;
    const editorCopy = editor.cloneNode(true) as HTMLDivElement;
    const hasImage = Boolean(editorCopy.querySelector('img[data-attachment-id]'));
    if (normalizedTopic.length < 1 || normalizedTitle.length < 2 || ((editorCopy.textContent?.trim().length ?? 0) < 2 && !hasImage)) {
      setMessage(t('태그를 입력하고 제목과 내용을 2자 이상 작성해주세요.', 'Add a tag and enter at least 2 characters for the title and post.'));
      return;
    }

    setSubmitting(true);
    setMessage('');
    let uploadedPaths: string[] = [];
    let createdPostId: string | null = null;
    try {
      const configured = await loadSupabaseBrowserConfig();
      if (!configured) throw new Error('Supabase is not configured');
      uploadedPaths = await uploadCommunityPhotos(images, user.uid);
      const imageUrls = uploadedPaths.map((path) => supabase.storage.from('community-images').getPublicUrl(path).data.publicUrl);
      const imageUrlById = new Map(images.map((image, index) => [image.id, imageUrls[index]]));
      editorCopy.querySelectorAll<HTMLImageElement>('img[data-attachment-id]').forEach((image) => {
        const url = imageUrlById.get(image.dataset.attachmentId ?? '');
        if (url) image.src = url;
        image.removeAttribute('data-attachment-id');
        image.removeAttribute('class');
      });
      editorCopy.querySelectorAll('button, figure > div').forEach((element) => element.remove());
      editorCopy.querySelectorAll('figure').forEach((figure) => { figure.removeAttribute('contenteditable'); figure.removeAttribute('data-attachment-id'); figure.removeAttribute('class'); });
      const normalizedContent = editorCopy.innerHTML.trim();
      const { data, error } = await supabase
        .from('posts')
        .insert({ author_id: user.uid, title: normalizedTitle, topic: normalizedTopic, content: normalizedContent, content_format: 'RICH_HTML', main_image_url: imageUrls[0] ?? null })
        .select('id, slug, title, topic, content, main_image_url, likes_count, comment_count, share_count, created_at')
        .single();
      if (error) throw error;
      createdPostId = data.id;
      if (imageUrls.length) {
        const { error: imageError } = await supabase.from('post_images').insert(imageUrls.map((imageUrl, sortOrder) => ({
          post_id: data.id,
          storage_path: uploadedPaths[sortOrder],
          image_url: imageUrl,
          sort_order: sortOrder,
        })));
        if (imageError) throw imageError;
      }

      onCreated({
        id: data.id,
        slug: data.slug,
        title: data.title,
        topic: data.topic,
        excerpt: data.content,
        imageUrl: data.main_image_url,
        authorName: user.displayName,
        authorImageUrl: user.photoURL,
        likesCount: data.likes_count ?? 0,
        commentCount: data.comment_count ?? 0,
        shareCount: data.share_count ?? 0,
        createdAt: data.created_at,
      });
      setTitle('');
      setTopic('');
      editor.innerHTML = '';
      contentSelectionRef.current = null;
      images.forEach((image) => releasePreview(image.preview));
      setImages([]);
      setOpen(false);
    } catch (error) {
      console.error('게시글 등록 실패:', error);
      if (createdPostId) await supabase.from('posts').delete().eq('id', createdPostId);
      if (uploadedPaths.length) await supabase.storage.from('community-images').remove(uploadedPaths);
      setMessage(t('글을 등록하지 못했어요. 잠시 후 다시 시도해주세요.', 'Could not publish the post. Try again shortly.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mb-2 rounded-3xl border border-[#eadfd7] bg-white p-2 shadow-[0_5px_18px_rgba(51,45,42,0.07)] sm:mb-3 sm:p-4">
      <div className="flex items-center gap-3">
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-extrabold text-primary1">
          {user?.photoURL ? <Image src={user.photoURL} alt="" fill sizes="32px" className="object-cover" /> : userName.slice(0, 1).toUpperCase()}
        </div>
        <button
          type="button"
          onClick={openComposer}
          className="min-h-11 flex-1 rounded-full bg-[#f5f2ef] px-3 text-left text-sm text-[#817873] transition hover:bg-[#eee8e3] sm:px-4"
        >
          {t(`${userName}님, 무슨 이야기를 나누고 싶으세요?`, `What's on your mind, ${userName}?`)}
        </button>
      </div>

      {open && (
        <ModalDialog label={t('글 작성', 'Create post')} className="backdrop:bg-black/55 sm:p-5" onDismiss={submitting ? undefined : () => setOpen(false)} dismissOnBackdrop>
        <form onSubmit={submit} className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col gap-3 overflow-y-auto rounded-t-3xl bg-white p-4 sm:rounded-3xl sm:p-6">
          <h2 id="community-composer-title" className="sr-only">{t('글 작성', 'Create post')}</h2>
          <span className="pointer-events-none absolute bottom-6 left-[35px] top-[60px] w-0.5 rounded-full bg-[#ddd6d1] sm:bottom-8 sm:left-[43px] sm:top-[68px]" aria-hidden />
          <button type="button" disabled={submitting} onClick={() => setOpen(false)} className="absolute right-3 top-3 z-10 rounded-full p-2 text-[#817873] hover:bg-[#f5f2ef]" aria-label={t('닫기', 'Close')}><FaXmark /></button>
          <div className="flex items-start gap-3 pr-10 sm:gap-4">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-extrabold text-primary1">
              {user?.photoURL ? <Image src={user.photoURL} alt="" fill sizes="40px" className="object-cover" /> : userName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-h-10 min-w-0 items-center gap-2 text-sm sm:text-base">
                <strong className="max-w-[42%] truncate font-extrabold text-[#332d2a]">{userName}</strong>
                <FaChevronRight className="shrink-0 text-xs text-[#b1a8a2]" aria-hidden />
                <div className="relative min-w-0 flex-1">
                  <input value={topic} onFocus={() => setTopicSuggestionsOpen(topicSuggestions.length > 0)} onBlur={() => window.setTimeout(() => setTopicSuggestionsOpen(false), 120)} onChange={(event) => { setTopic(event.target.value.replace(/[\s#]/g, '').slice(0, 20)); setTopicSuggestionsOpen(true); }} maxLength={20} placeholder={t('커뮤니티 또는 주제', 'Community or topic')} aria-label={t('글 주제', 'Post topic')} aria-autocomplete="list" className="w-full min-w-0 bg-transparent font-medium text-[#332d2a] outline-none placeholder:text-[#9a918b]" />
                  {topicSuggestionsOpen && topicSuggestions.length > 0 && <ul role="listbox" className="absolute left-0 top-full z-30 mt-2 max-h-48 w-full min-w-40 overflow-y-auto rounded-xl border border-[#eadfd7] bg-white p-1.5 shadow-xl">
                    {topicSuggestions.map((suggestion) => <li key={suggestion}><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { setTopic(suggestion); setTopicSuggestionsOpen(false); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#5f5752] hover:bg-primary-soft hover:text-primary1">#{suggestion}</button></li>)}
                  </ul>}
                </div>
              </div>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
                placeholder={t('새로운 소식이 있나요?', "What's new?")}
                aria-label={t('글 제목', 'Post title')}
                className="mt-1 w-full bg-transparent text-base font-medium text-[#332d2a] outline-none placeholder:text-[#9a918b] sm:text-lg"
                data-initial-focus
              />
            </div>
          </div>
          <div
            ref={contentEditorRef}
            contentEditable
            suppressContentEditableWarning
            data-placeholder={t('자세한 내용을 적어주세요.', 'Share more details.')}
            aria-label={t('글 내용', 'Post content')}
            onInput={rememberContentSelection}
            onKeyUp={rememberContentSelection}
            onPointerUp={rememberContentSelection}
            onBlur={rememberContentSelection}
            onClick={handleContentClick}
            className="ml-[52px] -mt-2 min-h-12 bg-transparent px-0 py-0 text-sm leading-6 text-[#332d2a] outline-none empty:before:pointer-events-none empty:before:text-[#9a918b] empty:before:content-[attr(data-placeholder)] sm:ml-[56px] [&_p]:min-h-6"
          />
          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden disabled={photosBusy} onChange={selectImages} />
          {message && <p className="ml-[52px] text-xs font-semibold text-alert sm:ml-[56px]" role="status">{message}</p>}
          <div className="ml-[52px] mt-1 flex items-center gap-2 pt-2 sm:ml-[56px]">
            <button type="button" disabled={photosBusy || images.length >= MAX_IMAGES} onMouseDown={(event) => { event.preventDefault(); rememberContentSelection(); }} onClick={() => fileInputRef.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-full px-2 text-[#817873] transition hover:bg-[#f5f2ef] hover:text-primary1 disabled:opacity-40" aria-label={t('사진 추가', 'Add photos')} title={t('사진 추가', 'Add photos')}><FaImage className="text-2xl" aria-hidden />{images.length > 0 && <span className="text-xs font-bold">{images.length}/{MAX_IMAGES}</span>}</button>
            <div className="ml-auto flex gap-2">
            <button type="button" disabled={submitting} onClick={() => setOpen(false)} className="rounded-full px-4 py-2 text-sm font-bold text-[#817873] hover:bg-[#f5f2ef]">
              {t('취소', 'Cancel')}
            </button>
            <button type="submit" disabled={photosBusy} className="rounded-full bg-primary1 px-5 py-2 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-50">
              {submitting ? t('등록 중...', 'Publishing...') : t('게시하기', 'Post')}
            </button>
            </div>
          </div>
        </form>
        </ModalDialog>
      )}
      {!open && message && <p className="mt-3 px-1 text-xs font-semibold text-alert" role="status">{message}</p>}
      {editingImage && <ImageEditor item={editingImage} onCancel={() => setEditingId(null)} onApply={applyCrop} />}
    </div>
  );
}

function CommunityFeed({ search, sort, initialPage, createdPosts }: {
  search: string;
  sort: CommunitySort;
  initialPage: CommunityFeedPage | null;
  createdPosts: CommunityFeedPost[];
}) {
  const { isEnglish } = useLanguage();
  const [page, setPage] = useState(initialPage);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(initialPage ? 'ready' : 'loading');
  const request = useRef<AbortController | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadPage = useCallback(async (cursor: string | null) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    try {
      const params = new URLSearchParams({ sort });
      if (search) params.set('search', search);
      if (cursor) params.set('cursor', cursor);
      const response = await fetch(`/api/community/posts?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Failed to load posts');
      const next = await response.json() as CommunityFeedPage;
      if (controller.signal.aborted) return;
      setPage((previous) => {
        if (!cursor || !previous) return next;
        const known = new Set(previous.posts.map((post) => post.id));
        return { posts: [...previous.posts, ...next.posts.filter((post) => !known.has(post.id))], nextCursor: next.nextCursor };
      });
      setStatus('ready');
    } catch {
      if (!controller.signal.aborted) setStatus('error');
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [search, sort]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  useEffect(() => {
    if (initialPage) return;
    const timer = window.setTimeout(() => void loadPage(null), 300);
    return () => window.clearTimeout(timer);
  }, [initialPage, loadPage]);

  const cursor = page?.nextCursor;
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !cursor || status !== 'ready') return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) void loadPage(cursor); },
      { rootMargin: '300px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [cursor, status, loadPage]);

  let posts = page?.posts ?? [];
  if (!search && sort === 'latest' && createdPosts.length) {
    const createdIds = new Set(createdPosts.map((post) => post.id));
    posts = [...createdPosts, ...posts.filter((post) => !createdIds.has(post.id))];
  }
  return (
    <>
      {posts.length > 0 ? (
        <div className="flex flex-col gap-2 sm:gap-3">
          {posts.map((post) => <CommunityCard key={post.id} post={post} />)}
        </div>
      ) : status === 'ready' && (
        <div className="rounded-3xl border border-[#eadfd7] bg-white px-6 py-16 text-center text-sm text-[#817873]">
          {isEnglish ? 'No stories have been posted yet.' : '아직 등록된 이야기가 없어요.'}
        </div>
      )}

      <div ref={sentinelRef} className="flex min-h-24 items-center justify-center py-6" aria-live="polite">
        {status === 'loading' && <span className="text-sm font-semibold text-[#817873]">{isEnglish ? 'Loading more stories...' : '이야기를 더 불러오는 중...'}</span>}
        {status === 'error' && <button type="button" onClick={() => void loadPage(page?.nextCursor ?? null)} className="rounded-full border border-primary1/30 bg-white px-4 py-2 text-sm font-bold text-primary1">{isEnglish ? 'Try again' : '다시 불러오기'}</button>}
        {status === 'ready' && !page?.nextCursor && posts.length > 0 && <span className="text-xs text-[#9a918b]">{isEnglish ? 'You have reached the end.' : '모든 이야기를 확인했어요.'}</span>}
      </div>
    </>
  );
}

export default function CommunityPageContent({ initialPage }: { initialPage: CommunityFeedPage | null }) {
  const { isEnglish } = useLanguage();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<CommunitySort>('latest');
  const [useInitialPage, setUseInitialPage] = useState(true);
  const [createdPosts, setCreatedPosts] = useState<CommunityFeedPost[]>([]);

  const resetFeed = () => {
    setUseInitialPage(false);
    setCreatedPosts([]);
  };

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col pb-7 pt-2 sm:py-10">
      <div className="mb-3 w-full">
        <label className="flex min-h-[54px] w-full items-center gap-3 rounded-full border border-[#eadfd7] bg-white px-5 transition focus-within:border-primary1 focus-within:ring-2 focus-within:ring-primary1/15">
          <FaMagnifyingGlass className="shrink-0 text-sm text-[#9a918b]" aria-hidden />
          <input value={search} onChange={(event) => {
            const value = event.target.value;
            if (value.trim() !== search.trim()) resetFeed();
            setSearch(value);
          }} maxLength={40} placeholder={isEnglish ? 'Search by name' : '이름 검색'} className="min-w-0 flex-1 bg-transparent text-sm text-[#332d2a] outline-none placeholder:text-[#9a918b]" />
        </label>
      </div>
      <CommunityComposer onCreated={(post) => {
        if (!search.trim() && sort === 'latest') setCreatedPosts((current) => [post, ...current]);
      }} />

      <div className="mb-2 mt-3 flex w-full justify-start sm:mb-3">
        <div className="relative">
          <select
            aria-label={isEnglish ? 'Sort posts' : '게시글 정렬'}
            value={sort}
            onChange={(event) => { resetFeed(); setSort(event.target.value === 'likes' ? 'likes' : 'latest'); }}
            className="h-10 min-w-[132px] cursor-pointer appearance-none rounded-xl border border-[#dedede] bg-white pl-2.5 pr-8 text-sm font-bold text-[#332d2a] shadow-sm transition-colors hover:border-primary1/50 hover:bg-[#faf8f7] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary1/25"
          >
            <option value="latest">{isEnglish ? 'Latest' : '최신순'}</option>
            <option value="likes">{isEnglish ? 'Most liked' : '좋아요 많은 순'}</option>
          </select>
          <MdArrowDropDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4" aria-hidden />
        </div>
      </div>

      <CommunityFeed key={`${sort}:${search.trim()}`} sort={sort} search={search.trim()} initialPage={useInitialPage ? initialPage : null} createdPosts={createdPosts} />
    </section>
  );
}
