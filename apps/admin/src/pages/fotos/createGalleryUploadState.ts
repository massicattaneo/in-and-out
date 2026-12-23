import {
  stripTrailingSlashes,
  type AdminGalleryPhoto,
  type GalleryCategoryId,
} from "@in-and-out/domain";
import { createSignal } from "solid-js";
import {
  deriveTitleFromFilename,
  formatGalleryError,
  formatUploadSuccessMessage,
  type GalleryUploadSizes,
} from "./galleryFormatting";

interface GalleryUploadRequest {
  file: File;
  category: GalleryCategoryId;
  titleEs: string;
  titleEn: string;
  featured: boolean;
  apiBaseUrl: string;
}

interface GalleryUploadPayload {
  photo?: AdminGalleryPhoto;
  sizes?: GalleryUploadSizes;
  error?: string;
}

async function uploadGalleryPhoto(request: GalleryUploadRequest) {
  const formData = new FormData();
  formData.append("file", request.file);
  formData.append("category", request.category);
  formData.append("titleEs", request.titleEs);
  if (request.titleEn) {
    formData.append("titleEn", request.titleEn);
  }
  formData.append("featured", request.featured ? "true" : "false");

  const base = stripTrailingSlashes(request.apiBaseUrl.trim());
  const response = await fetch(`${base}/api/admin/gallery/upload`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  const payload = (await response.json().catch(() => null)) as GalleryUploadPayload | null;
  if (!response.ok || !payload?.photo) {
    throw new Error(payload?.error || `Error al subir imagen (HTTP ${response.status})`);
  }
  return { photo: payload.photo, sizes: payload.sizes };
}

function createUploadFormFields() {
  const [open, setOpen] = createSignal(false);
  const [file, setFile] = createSignal<File | null>(null);
  const [previewUrl, setPreviewUrl] = createSignal<string | null>(null);
  const [category, setCategory] = createSignal<GalleryCategoryId>("brows");
  const [titleEs, setTitleEs] = createSignal("");
  const [titleEn, setTitleEn] = createSignal("");
  const [featured, setFeatured] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const handleFileChange = (nextFile: File | null) => {
    const prev = previewUrl();
    if (prev) URL.revokeObjectURL(prev);
    setFile(nextFile);
    setError(null);
    if (!nextFile) {
      setPreviewUrl(null);
      return;
    }
    setPreviewUrl(URL.createObjectURL(nextFile));
    if (!titleEs().trim()) {
      const cleanName = deriveTitleFromFilename(nextFile.name);
      if (cleanName) setTitleEs(cleanName);
    }
  };

  const reset = () => {
    handleFileChange(null);
    setTitleEs("");
    setTitleEn("");
    setFeatured(false);
    setError(null);
  };

  return {
    open,
    setOpen,
    file,
    previewUrl,
    category,
    setCategory,
    titleEs,
    setTitleEs,
    titleEn,
    setTitleEn,
    featured,
    setFeatured,
    error,
    setError,
    handleFileChange,
    reset,
  };
}

export interface GalleryUploadDeps {
  getApiBaseUrl: () => string;
  onUploaded: (photo: AdminGalleryPhoto, successMessage: string) => void;
  onClearBanner: () => void;
}

type UploadFormFields = ReturnType<typeof createUploadFormFields>;

function validateUploadSubmission(
  fields: UploadFormFields,
): { file: File; titleEs: string } | null {
  const selectedFile = fields.file();
  if (!selectedFile) {
    fields.setError("Selecciona una imagen primero.");
    return null;
  }
  const trimmedTitleEs = fields.titleEs().trim();
  if (!trimmedTitleEs) {
    fields.setError("El título en español es obligatorio.");
    return null;
  }
  return { file: selectedFile, titleEs: trimmedTitleEs };
}

function createUploadSubmitHandler(fields: UploadFormFields, deps: GalleryUploadDeps) {
  const [uploading, setUploading] = createSignal(false);

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const validated = validateUploadSubmission(fields);
    if (!validated) return;

    setUploading(true);
    fields.setError(null);
    deps.onClearBanner();
    try {
      const result = await uploadGalleryPhoto({
        file: validated.file,
        category: fields.category(),
        titleEs: validated.titleEs,
        titleEn: fields.titleEn().trim(),
        featured: fields.featured(),
        apiBaseUrl: deps.getApiBaseUrl(),
      });
      deps.onUploaded(result.photo, formatUploadSuccessMessage(result.sizes));
      fields.reset();
      fields.setOpen(false);
    } catch (err) {
      fields.setError(formatGalleryError(err, "Error al subir la foto."));
    } finally {
      setUploading(false);
    }
  };

  return { uploading, handleSubmit };
}

export function createGalleryUploadState(deps: GalleryUploadDeps) {
  const fields = createUploadFormFields();
  const { uploading, handleSubmit } = createUploadSubmitHandler(fields, deps);

  const toggleOpen = () => {
    fields.setOpen((visible) => !visible);
    fields.setError(null);
  };

  const cancel = () => {
    fields.reset();
    fields.setOpen(false);
  };

  return {
    open: fields.open,
    file: fields.file,
    previewUrl: fields.previewUrl,
    category: fields.category,
    setCategory: fields.setCategory,
    titleEs: fields.titleEs,
    setTitleEs: fields.setTitleEs,
    titleEn: fields.titleEn,
    setTitleEn: fields.setTitleEn,
    featured: fields.featured,
    setFeatured: fields.setFeatured,
    uploading,
    error: fields.error,
    toggleOpen,
    handleFileChange: fields.handleFileChange,
    cancel,
    handleSubmit,
  };
}

export type GalleryUploadState = ReturnType<typeof createGalleryUploadState>;
