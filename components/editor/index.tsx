import { ChangeEventHandler, FC, useEffect, useState, useCallback, useRef } from "react";
import { useEditor, EditorContent, getMarkRange, Range } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";

import StarterKit from "@tiptap/starter-kit";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import { TextAlign } from "@tiptap/extension-text-align";
import { Underline } from "@tiptap/extension-underline";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Link } from "@tiptap/extension-link";
import { Youtube } from "@tiptap/extension-youtube";
import { CustomImage } from "./CustomImage";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableCell } from "@tiptap/extension-table-cell";
import { BubbleMenu as BubbleMenuExtension } from "@tiptap/extension-bubble-menu";

import ToolBar from "./ToolBar";
import EditLink from "./Link/EditLink";
import EditImage from "./Image/EditImage";
import EditCloudinaryVideo from "./EditCloudinaryVideo";
import CloudinaryVideo from "./CloudinaryVideo";
import GalleryModal, { ImageSelectionResult } from "./GalleryModal";
import ImageGalleryInsertModal from "./GalleryModal/ImageGalleryInsertModal";
import { ImageGallery, GalleryImage } from "./ImageGallery";
import axios from "axios";
import SEOForm, { SeoResult } from "./SeoForm";
import ThumbnailSelector from "./ThumbnailSelector";
import WordCount from "./WordCount";
import { toast } from "react-toastify";
import R2ImageModal, { R2ImageSelectionResult } from "./R2ImageModal";
import { FiTrash2 } from "react-icons/fi";

import QASection from "./QASection";
import { FaqItem } from "../../utils/types";

export interface FinalPost extends SeoResult {
  id?: string;
  title: string;
  content: string;
  thumbnail?: File | string;
  focusKeyword: string;
  isDraft?: boolean;
  isFeatured?: boolean; // Bài viết nổi bật
  author?: string;
  faq?: FaqItem[];
}

interface Props {
  initialValue?: FinalPost;
  btnTitle?: string;
  busy?: boolean;
  onSubmit(post: FinalPost): void;
}

const Editor: FC<Props> = ({
  initialValue,
  btnTitle = "Đăng bài",
  busy = false,
  onSubmit,
}): JSX.Element => {
  const [selectionRange, setSelectionRange] = useState<Range>();
  const lastSelectionRef = useRef<{ from: number; to: number } | null>(null);
  const [showGallery, setShowGallery] = useState(false);
  const [showR2Modal, setShowR2Modal] = useState(false);
  const [showImageGallery, setShowImageGallery] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [isDraft, setIsDraft] = useState(true); // Mặc định là nháp khi tạo mới
  const [isFeatured, setIsFeatured] = useState(false); // Mặc định không phải bài nổi bật
  const [featuredCount, setFeaturedCount] = useState(0); // Số bài nổi bật hiện tại
  const [images, setImages] = useState<{ src: string; altText?: string; id?: string }[]>([]);
  const [loadingImages, setLoadingImages] = useState(true); // Loading state cho images
  const [seoInitialValue, setSeoInitialValue] = useState<SeoResult>();
  const [post, setPost] = useState<FinalPost>({
    title: "",
    content: "",
    meta: "",
    tags: "",
    slug: "",
    category: "",
    focusKeyword: "",
    author: "",
    faq: [],
  });
  const [authors, setAuthors] = useState<{ _id: string; name: string }[]>([]);

  // Kiểm tra xem có phải đang tạo bài viết mới không
  const isCreatingNewPost = !initialValue?.id;

  const [generatingFaqs, setGeneratingFaqs] = useState(false);

  const handleGenerateAiFaqs = async () => {
    const editorContent = editor ? editor.getHTML() : "";
    const cleanContent = editor ? editor.getText().trim() : "";

    if (!post.title?.trim() && cleanContent.length < 30) {
      toast.warning("Vui lòng nhập tiêu đề hoặc nội dung bài viết trước khi tạo FAQ bằng Gemini AI!");
      return;
    }

    setGeneratingFaqs(true);
    try {
      const { data } = await axios.post("/api/ai/generate", {
        type: "faqs",
        title: post.title || "",
        content: editorContent || cleanContent,
      });

      if (data?.faqs && Array.isArray(data.faqs) && data.faqs.length > 0) {
        setPost((prev) => ({ ...prev, faq: data.faqs }));
        toast.success(`Đã tạo ${data.faqs.length} câu hỏi thường gặp bằng Gemini AI thành công!`);
      }
    } catch (err: any) {
      console.error("Lỗi tạo FAQ bằng AI:", err);
      toast.error(err.response?.data?.error || "Không thể tạo FAQ bằng Gemini AI. Vui lòng thử lại!");
    } finally {
      setGeneratingFaqs(false);
    }
  };

  // Button featured bị disable khi đủ 4 bài VÀ bài hiện tại chưa phải featured
  const featuredDisabled = featuredCount >= 4 && !isFeatured;

  // Fetch số bài nổi bật hiện tại
  useEffect(() => {
    axios.get("/api/posts/featured")
      .then(({ data }) => setFeaturedCount(data.count ?? 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    axios.get("/api/authors")
      .then(({ data }) => setAuthors(data.authors || []))
      .catch(() => {});
  }, []);

  const fetchImages = async (retryCount = 0) => {
    const maxRetries = 3;
    setLoadingImages(true);
    try {
      const { data } = await axios("/api/image", {
        timeout: 30000, // 30 giây timeout
      });
      setImages(data.images || []);
      setLoadingImages(false);
    } catch (error: any) {
      console.error('Error fetching images:', error);

      // Retry logic nếu chưa vượt quá số lần thử
      if (retryCount < maxRetries) {
        const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff: 1s, 2s, 4s
        console.log(`Retrying fetchImages in ${delay}ms (attempt ${retryCount + 1}/${maxRetries})`);
        setTimeout(() => {
          fetchImages(retryCount + 1);
        }, delay);
      } else {
        // Nếu đã thử hết, set mảng rỗng để UI vẫn hoạt động
        console.warn('Failed to fetch images after all retries, using empty array');
        setImages([]);
        setLoadingImages(false);
      }
    }
  };

  const handleImageUpload = async (imageData: File | { file: File; altText: string }) => {
    setUploading(true);
    try {
      const formData = new FormData();

      // Kiểm tra xem có phải là object chứa file và altText không
      if (typeof imageData === 'object' && 'file' in imageData && 'altText' in imageData) {
        formData.append("image", imageData.file);
        formData.append("altText", imageData.altText);
      } else {
        // Fallback cho trường hợp chỉ có file
        formData.append("image", imageData as File);
        formData.append("altText", "");
      }

      const { data } = await axios.post("/api/image", formData, {
        timeout: 60000, // 60 giây timeout cho upload
      });

      console.log('[handleImageUpload] Upload response:', data);

      // Thêm ảnh mới vào đầu danh sách với format đúng
      const newImage = {
        src: data.src,
        altText: data.altText || "",
        id: data.id || data.src // Fallback nếu không có id
      };

      setImages(prev => {
        // Kiểm tra xem ảnh đã tồn tại chưa (tránh duplicate)
        const exists = prev.some(img => img.src === newImage.src || img.id === newImage.id);
        if (exists) {
          console.log('[handleImageUpload] Image already exists, skipping');
          return prev;
        }
        return [newImage, ...prev];
      });

      toast.success("Upload ảnh thành công!");

      // Refresh lại danh sách từ server để đảm bảo đồng bộ
      // (chạy sau một chút để đảm bảo database đã được cập nhật)
      setTimeout(() => {
        fetchImages(0).catch(err => console.error('Error refreshing images:', err));
      }, 500);
    } catch (error: any) {
      console.error('Error uploading image:', error);
      const errorMessage = error.response?.data?.error || error.message || "Có lỗi xảy ra khi upload ảnh";
      toast.error(errorMessage);
    } finally {
      setUploading(false);
    }
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Link.configure({
        autolink: false,
        linkOnPaste: false,
        openOnClick: false,
        HTMLAttributes: {
          target: "",
          // Tiptap mặc định gắn "noopener noreferrer nofollow" cho mọi link.
          rel: null,
        },
      }),
      Placeholder.configure({
        placeholder: "Viết bài nhớ chuẩn SEO",
      }),
      Youtube.configure({
        HTMLAttributes: {
          class: "w-full aspect-video",
        },
      }),
      CustomImage.configure({
        HTMLAttributes: {
          class: "mx-auto",
        },
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
      BubbleMenuExtension,
      ImageGallery,
      CloudinaryVideo,
    ],

    editorProps: {
      handleClickOn(view, _pos, node, nodePos) {
        if (node.type.name === "image") {
          try {
            view.dispatch(
              view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos))
            );
            return true;
          } catch (_) {}
        }
        return false;
      },
      handleClick(view, pos, event) {
        const target = event.target as HTMLElement;
        const figureEl = target?.closest?.("figure.image-caption-wrapper") as HTMLElement | null;
        const imgTarget = figureEl || (target && target.tagName === "IMG" ? target : null);
        if (imgTarget) {
          try {
            const candidatePositions = [
              view.posAtDOM(imgTarget, 0),
              pos,
              Math.max(0, pos - 1),
            ];
            for (const candidate of candidatePositions) {
              const nodeAtPos = view.state.doc.nodeAt(candidate);
              if (nodeAtPos && nodeAtPos.type.name === "image") {
                view.dispatch(
                  view.state.tr.setSelection(NodeSelection.create(view.state.doc, candidate))
                );
                return true;
              }
            }
          } catch (_) {}
        }
        const { state } = view;
        const selectionRange = getMarkRange(
          state.doc.resolve(pos),
          state.schema.marks.link
        );
        if (selectionRange) setSelectionRange(selectionRange);
      },
      attributes: {
        class:
          "blog prose prose-lg focus:outline-none dark:prose-invert max-w-full mx-auto h-full",
      },
    },
  });

  // Tự động ghi nhớ vị trí con trỏ chuột khi đang gõ/click trong editor để chèn ảnh đúng chỗ
  useEffect(() => {
    if (!editor) return;

    const saveSelection = () => {
      if (!showR2Modal && !showGallery && !showImageGallery) {
        const { from, to } = editor.state.selection;
        lastSelectionRef.current = { from, to };
      }
    };

    editor.on("selectionUpdate", saveSelection);
    editor.on("focus", saveSelection);
    return () => {
      editor.off("selectionUpdate", saveSelection);
      editor.off("focus", saveSelection);
    };
  }, [editor, showR2Modal, showGallery, showImageGallery]);

  const openGalleryModal = () => {
    if (editor) {
      const { from, to } = editor.state.selection;
      lastSelectionRef.current = { from, to };
    }
    setShowGallery(true);
  };

  const openR2Modal = () => {
    if (editor) {
      const { from, to } = editor.state.selection;
      lastSelectionRef.current = { from, to };
    }
    setShowR2Modal(true);
  };

  const openImageGalleryModal = () => {
    if (editor) {
      const { from, to } = editor.state.selection;
      lastSelectionRef.current = { from, to };
    }
    setShowImageGallery(true);
  };

  const restoreSelection = () => {
    if (!editor) return;
    const target = lastSelectionRef.current;
    if (!target || typeof target.from !== "number") return;
    try {
      const docSize = editor.state.doc.content.size;
      const validFrom = Math.min(Math.max(0, target.from), docSize);
      const validTo = Math.min(Math.max(0, target.to), docSize);
      editor.commands.setTextSelection({ from: validFrom, to: validTo });
    } catch (err) {
      console.warn("Không thể khôi phục vị trí con trỏ:", err);
    }
  };

  const handleImageSelection = (result: ImageSelectionResult) => {
    if (!editor) return;
    const target = lastSelectionRef.current;
    restoreSelection();
    (editor.chain().focus() as any)
      .setImage({
        src: result.src,
        alt: result.altText || "",
        pos: target?.from,
      })
      .run();
  };

  const handleR2ImageSelection = (result: R2ImageSelectionResult) => {
    if (!editor) return;
    const target = lastSelectionRef.current;
    restoreSelection();

    let chain = (editor.chain().focus() as any).setImage({
      src: result.src,
      alt: result.altText || "",
      caption: result.caption || "",
      width: result.width || "100%",
      aspectRatio: result.aspectRatio || "auto",
      alignment: result.alignment || "center",
      objectFit: result.objectFit || "cover",
      objectPosition: result.objectPosition || "50% 50%",
      pos: target?.from,
    });

    (result.extra || []).forEach((img) => {
      chain = chain.setImage({
        src: img.src,
        alt: img.altText || "",
        width: result.width || "100%",
        aspectRatio: result.aspectRatio || "auto",
        alignment: result.alignment || "center",
      });
    });

    chain.run();
  };

  const handleImageGallerySelection = (galleryImages: GalleryImage[]) => {
    if (!editor) return;
    (editor.chain().focus() as any).setImageGallery({ images: galleryImages }).run();
  };

  const handleSubmit = () => {
    if (!editor) return;
    onSubmit({
      ...post,
      content: editor.getHTML(),
      isDraft: false,
      isFeatured,
      faq: post.faq || [],
    });
  };

  const saveDraft = useCallback(async () => {
    if (!editor || !isCreatingNewPost) return;

    setSavingDraft(true);
    try {
      const formData = new FormData();
      formData.append("title", post.title || "Nháp bài viết");
      formData.append("content", editor.getHTML());
      formData.append("meta", post.meta || "");
      formData.append("slug", post.slug || `draft-${Date.now()}`);
      formData.append("category", post.category || "");
      formData.append("author", post.author || "");

      // Xử lý tags an toàn hơn
      let tagsArray: string[] = [];
      if (post.tags) {
        if (typeof post.tags === 'string') {
          tagsArray = post.tags.split(',').filter((tag: string) => tag.trim() !== '');
        } else if (Array.isArray(post.tags)) {
          tagsArray = (post.tags as any[]).filter((tag: any) => typeof tag === 'string');
        }
      }
      // Đảm bảo luôn gửi một mảng hợp lệ
      formData.append("tags", JSON.stringify(tagsArray || []));
      formData.append("faq", JSON.stringify(post.faq || []));

      if (post.id) {
        formData.append("postId", post.id);
      }

      if (post.thumbnail instanceof File) {
        formData.append("thumbnail", post.thumbnail);
      } else if (typeof post.thumbnail === "string" && post.thumbnail) {
        formData.append("thumbnailUrl", post.thumbnail);
        formData.append("thumbnail", post.thumbnail);
      }

      const { data } = await axios.post("/api/posts/draft", formData);

      // Cập nhật post ID nếu là nháp mới
      if (!post.id && data.post._id) {
        setPost(prev => ({ ...prev, id: data.post._id }));
        setIsDraft(true); // Đảm bảo trạng thái là nháp
      }

      // Toast thành công
      toast.success("Nháp bài viết đã được lưu thành công!");
    } catch (error) {
      console.error("Lỗi lưu nháp:", error);
      toast.error("Có lỗi xảy ra khi lưu nháp bài viết!");
    } finally {
      setSavingDraft(false);
    }
  }, [editor, post, isCreatingNewPost]);

  const publishDraft = useCallback(async () => {
    if (!post.id) {
      return;
    }

    setPublishing(true);
    try {
      const { data } = await axios.put("/api/posts/draft", {
        postId: post.id,
        isDraft: false
      });

      // Cập nhật trạng thái local
      setIsDraft(false);

      // Toast thành công
      toast.success("Bài viết đã được công khai thành công!");

      // Chuyển hướng sau khi hiển thị toast
      setTimeout(() => {
        window.location.href = "/dashboard/bai-viet";
      }, 1500);
    } catch (error: any) {
      console.error("Lỗi công khai bài viết:", error);
      toast.error("Có lỗi xảy ra khi công khai bài viết!");
    } finally {
      setPublishing(false);
    }
  }, [post.id]);

  const convertToDraft = useCallback(async () => {
    if (!post.id) {
      return;
    }

    setSavingDraft(true);
    try {
      const { data } = await axios.put("/api/posts/draft", {
        postId: post.id,
        isDraft: true
      });

      // Cập nhật trạng thái local
      setIsDraft(true);

      // Toast thành công
      toast.success("Bài viết đã được chuyển về lưu nháp!");
    } catch (error: any) {
      console.error("Lỗi chuyển về nháp:", error);
      toast.error("Có lỗi xảy ra khi chuyển về nháp!");
    } finally {
      setSavingDraft(false);
    }
  }, [post.id]);







  const updateTitle: ChangeEventHandler<HTMLInputElement> = ({ target }) =>
    setPost({ ...post, title: target.value });

  const updateAuthor: ChangeEventHandler<HTMLSelectElement> = ({ target }) =>
    setPost({ ...post, author: target.value });

  const updateSeoValue = (result: SeoResult) => setPost({ ...post, ...result });

  const updateThumbnail = (fileOrUrl: File | string) => setPost({ ...post, thumbnail: fileOrUrl });

  useEffect(() => {
    if (editor && selectionRange) {
      editor.commands.setTextSelection(selectionRange);
    }
  }, [editor, selectionRange]);

  useEffect(() => {
    fetchImages();
  }, []);

  useEffect(() => {
    if (!editor) return;

    const refreshVideoRatios = () => {
      const videos = Array.from(editor.view.dom.querySelectorAll("video[data-cloudinary-video]"));
      videos.forEach((video) => {
        const element = video as HTMLVideoElement;
        if (element.dataset.ratioListener !== "true") {
          element.addEventListener("loadedmetadata", handleMetadata);
          element.dataset.ratioListener = "true";
        }
        const wrapper = element.closest(".cloudinary-video-embed") as HTMLElement | null;
        if (!wrapper || !element.videoWidth || !element.videoHeight) return;

        const isSquare =
          Math.abs(element.videoWidth - element.videoHeight) /
            Math.max(element.videoWidth, element.videoHeight) <
          0.12;
        const aspectRatio = isSquare
          ? "square"
          : element.videoHeight > element.videoWidth
          ? "vertical"
          : "horizontal";
        const aspectValue =
          aspectRatio === "square" ? "1 / 1" : aspectRatio === "vertical" ? "9 / 16" : "16 / 9";
        const maxWidth =
          aspectRatio === "vertical" ? "420px" : aspectRatio === "square" ? "640px" : "100%";

        wrapper.dataset.aspectRatio = aspectRatio;
        wrapper.style.aspectRatio = aspectValue;
        wrapper.style.maxWidth = maxWidth;
      });
    };

    const handleMetadata = () => refreshVideoRatios();
    const videos = Array.from(editor.view.dom.querySelectorAll("video[data-cloudinary-video]"));
    videos.forEach((video) => {
      if ((video as HTMLVideoElement).readyState >= 1) handleMetadata();
    });
    editor.on("update", refreshVideoRatios);
    refreshVideoRatios();

    return () => {
      videos.forEach((video) => video.removeEventListener("loadedmetadata", handleMetadata));
      editor.off("update", refreshVideoRatios);
    };
  }, [editor, initialValue?.content]);

  useEffect(() => {
    if (initialValue) {
      const authorId = typeof initialValue.author === "object" && initialValue.author
        ? (initialValue.author as any)._id
        : initialValue.author || "";

      setPost({
        ...initialValue,
        author: authorId,
        faq: initialValue.faq || [],
      });
      editor?.commands.setContent(initialValue.content);

      const { meta, slug, tags, category, focusKeyword } = initialValue;
      setSeoInitialValue({ meta, slug, tags, category, focusKeyword });

      // Cập nhật trạng thái nháp từ initialValue
      // Nếu đang edit bài viết có sẵn, giữ nguyên trạng thái isDraft từ database
      // Nếu tạo mới (không có id), mặc định là draft
      setIsDraft(initialValue.isDraft ?? true);

      // Cập nhật trạng thái nổi bật từ initialValue
      setIsFeatured(initialValue.isFeatured ?? false);
    }
  }, [initialValue, editor]);

  // Kiểm tra xem có ảnh đang được chọn trong editor không
  const [isImageSelected, setIsImageSelected] = useState(false);

  useEffect(() => {
    if (!editor) return;

    const checkImageSelection = () => {
      setIsImageSelected(editor.isActive("image"));
    };

    editor.on("selectionUpdate", checkImageSelection);
    editor.on("transaction", checkImageSelection);

    return () => {
      editor.off("selectionUpdate", checkImageSelection);
      editor.off("transaction", checkImageSelection);
    };
  }, [editor]);

  const handleDeleteSelectedImage = () => {
    if (!editor) return;
    editor.chain().focus().deleteSelection().run();
    setIsImageSelected(false);
    toast.success("Đã xóa ảnh được chọn!");
  };

  return (
    <>
      <div className="flex flex-col lg:flex-row gap-6 w-full items-start">
        {/* Left Column */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Content Card */}
          <div className="bg-white dark:bg-slate-800/90 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6 flex flex-col h-[calc(100vh-140px)] min-h-[550px] overflow-hidden">
            <div className="flex items-center justify-between mb-2 flex-shrink-0">
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Nội dung bài viết *</h2>
                {isImageSelected && (
                  <button
                    type="button"
                    onClick={handleDeleteSelectedImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer animate-in fade-in"
                    title="Xóa ảnh đang chọn khỏi nội dung bài viết"
                  >
                    <FiTrash2 size={14} />
                    <span>Xóa ảnh đã chọn</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                {(isCreatingNewPost || (!isDraft && post.id)) && (
                  <button
                    onClick={isCreatingNewPost ? saveDraft : convertToDraft}
                    disabled={savingDraft || publishing}
                    className={`flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg transition-colors font-medium text-sm ${(savingDraft || publishing) ? 'opacity-70 cursor-not-allowed' : ''}`}
                  >
                    {(savingDraft || publishing) ? (
                      <svg className="animate-spin h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                      </svg>
                    )}
                    <span className="whitespace-nowrap">{savingDraft ? "Đang lưu..." : (isCreatingNewPost ? "Lưu nháp" : "Về nháp")}</span>
                  </button>
                )}

                {post.id && isDraft && (
                  <button
                    onClick={publishDraft}
                    disabled={publishing}
                    className={`flex items-center justify-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-medium text-sm ${publishing ? 'opacity-70 cursor-not-allowed' : ''}`}
                  >
                    {publishing ? (
                      <svg className="animate-spin h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    )}
                    <span className="whitespace-nowrap">{publishing ? "Đang xử lý..." : "Công khai"}</span>
                  </button>
                )}

                <button
                  onClick={handleSubmit}
                  disabled={busy}
                  className={`flex items-center justify-center gap-2 px-4 py-2 bg-[#105d97] hover:bg-[#0e4d7a] text-white rounded-lg transition-colors font-medium text-sm ${busy ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  {busy ? (
                    <svg className="animate-spin h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                  )}
                  <span className="whitespace-nowrap">{busy ? "Đang đăng..." : btnTitle}</span>
                </button>
              </div>
            </div>

            <div className="border border-gray-200 dark:border-slate-700 rounded-lg flex flex-col bg-white dark:bg-slate-900 flex-1 min-h-0 overflow-hidden">
              <div className="bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 p-2 flex-shrink-0 z-20 sticky top-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <ToolBar
                  editor={editor}
                  onOpenImageClick={openGalleryModal}
                  onOpenR2ModalClick={openR2Modal}
                  onOpenGalleryClick={openImageGalleryModal}
                />
              </div>

              <div className="p-4 w-full flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                {editor ? <EditLink editor={editor} /> : null}
                {editor ? (
                  <EditImage
                    editor={editor}
                    postTitle={post.title}
                    focusKeyword={post.focusKeyword}
                  />
                ) : null}
                {editor ? <EditCloudinaryVideo editor={editor} /> : null}
                <div className="editor-content min-h-full">
                  <EditorContent editor={editor} className="min-h-[500px]" />
                </div>
              </div>
            </div>

            <div className="mt-3 text-sm text-gray-500 dark:text-slate-400 flex-shrink-0">
              <WordCount editor={editor} />
            </div>
          </div>

          {/* QA / FAQ Section for GEO & AIO */}
          <QASection
            value={post.faq || []}
            onChange={(faq) => setPost((prev) => ({ ...prev, faq }))}
            onGenerateAi={handleGenerateAiFaqs}
            isGenerating={generatingFaqs}
          />
        </div>

        {/* Basic Info - Right 350px */}
        <div className="sticky top-6 z-10 h-fit pr-1 pb-2 w-full lg:w-[350px] shrink-0">
          {/* Basic Info & SEO Combine */}
          <div className="bg-white dark:bg-slate-800/90 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6 space-y-3">
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Thông tin cơ bản</h2>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                  Tiêu đề bài viết *
                </label>
                <input
                  type="text"
                  className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 focus:ring-2 focus:ring-[#105d97] focus:border-transparent outline-none"
                  placeholder="Tiêu đề bài viết..."
                  onChange={updateTitle}
                  value={post.title}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                  Tác giả bài viết
                </label>
                <select
                  className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-[#105d97] focus:border-transparent outline-none bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
                  onChange={updateAuthor}
                  value={post.author || ""}
                >
                  <option value="">Chọn tác giả...</option>
                  {authors.map((author) => (
                    <option key={author._id} value={author._id}>
                      {author.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="">
              <SEOForm
                onChange={updateSeoValue}
                title={post.title}
                editor={editor}
                initialValue={seoInitialValue}
              />
            </div>
          </div>

          {/* Thumbnail */}
          <div className="bg-white dark:bg-slate-800/90 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6 mt-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100 mb-4">Hình ảnh đại diện</h2>
            <ThumbnailSelector
              initialValue={post.thumbnail as string}
              onChange={updateThumbnail}
              images={images}
              uploading={uploading || loadingImages}
              onFileSelect={handleImageUpload}
              onImageFromGallery={(imageUrl) => {
                setPost(prev => ({ ...prev, thumbnail: imageUrl }));
              }}
            />
          </div>

          {/* Bài viết nổi bật */}
          <div className="bg-white dark:bg-slate-800/90 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 p-6 mt-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100 mb-2">Bài viết nổi bật</h2>
            <p className="text-sm text-gray-500 dark:text-slate-400 mb-4">
              Tối đa 4 bài viết nổi bật được hiển thị ở đầu trang /bai-viet.
            </p>
            <button
              type="button"
              onClick={() => !featuredDisabled && setIsFeatured((prev) => !prev)}
              disabled={featuredDisabled}
              title={featuredDisabled ? "Đã đủ 4 bài nổi bật. Vào dashboard/bai-viet để quản lý." : ""}
              className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg border-2 transition-all duration-200 font-medium text-sm ${
                featuredDisabled
                  ? "border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-900 text-gray-300 dark:text-slate-600 cursor-not-allowed opacity-60"
                  : isFeatured
                  ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                  : "border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-900 text-gray-500 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-600"
              }`}
            >
              <svg
                className={`w-5 h-5 flex-shrink-0 ${featuredDisabled ? "text-gray-300" : isFeatured ? "text-amber-500" : "text-gray-400"}`}
                fill={isFeatured && !featuredDisabled ? "currentColor" : "none"}
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                />
              </svg>
              {isFeatured ? "Đang là bài viết nổi bật" : "Đánh dấu là nổi bật"}
            </button>
          </div>

        </div>
      </div>

      <GalleryModal
        visible={showGallery}
        onClose={() => setShowGallery(false)}
        onSelect={handleImageSelection}
        images={images}
        onFileSelect={handleImageUpload}
        uploading={uploading || loadingImages}
      />
      <R2ImageModal
        visible={showR2Modal}
        onClose={() => setShowR2Modal(false)}
        onSelect={handleR2ImageSelection}
        postTitle={post.title}
        focusKeyword={post.focusKeyword}
      />
      <ImageGalleryInsertModal
        visible={showImageGallery}
        onClose={() => setShowImageGallery(false)}
        onSelect={handleImageGallerySelection}
        images={images}
      />
      <style jsx global>{`
        .tiptap-table {
          display: block;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          max-width: 100%;
          width: max-content !important;
          margin: 1.5em auto !important;
        }
        .ProseMirror img.ProseMirror-selectednode,
        .ProseMirror figure.image-caption-wrapper.ProseMirror-selectednode {
          outline: 2px solid #105d97;
          outline-offset: 3px;
          border-radius: 12px;
        }
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f8fafc;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: #cbd5e1;
          border-radius: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #94a3b8;
        }
        html.dashboard-dark .custom-scrollbar::-webkit-scrollbar-track {
          background: #0f172a;
        }
        html.dashboard-dark .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: #334155;
        }
        html.dashboard-dark .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: #475569;
        }
        .cloudinary-video-embed[data-aspect-ratio="vertical"] {
          width: 100% !important;
          max-width: 420px !important;
          margin-left: auto !important;
          margin-right: auto !important;
        }
        .cloudinary-video-embed[data-aspect-ratio="square"] {
          width: 100% !important;
          max-width: 640px !important;
          margin-left: auto !important;
          margin-right: auto !important;
        }
        .cloudinary-video-embed[data-aspect-ratio="horizontal"] {
          width: 100% !important;
          max-width: 100% !important;
          margin-left: auto !important;
          margin-right: auto !important;
        }
        .cloudinary-video-embed {
          margin: 1.5em auto;
          border-radius: 0.75rem;
          overflow: hidden;
          background: #000;
        }
        .cloudinary-video-embed video {
          display: block;
          width: 100% !important;
          height: 100% !important;
          object-fit: contain;
          margin: 0 !important;
          padding: 0 !important;
        }
        @media (max-width: 767px) {
          .cloudinary-video-embed[data-aspect-ratio="vertical"],
          .cloudinary-video-embed[data-aspect-ratio="square"] {
            max-width: 100% !important;
          }
        }
      `}</style>
    </>
  );
};

export default Editor;
