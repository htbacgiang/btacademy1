import { FC, useEffect, useState } from "react";
import { Editor } from "@tiptap/react";
import { getEditorLinkAttributes } from "../../../utils/internalLinks";
import { AiFillCaretDown } from "react-icons/ai";
import { RiDoubleQuotesL } from "react-icons/ri";
import { MdFormatAlignCenter, MdFormatAlignRight, MdFormatAlignLeft } from "react-icons/md";
import {
  BsTypeBold,
  BsTypeItalic,
  BsTypeUnderline,
  BsTypeStrikethrough,
  BsCode,
  BsBraces,
  BsListOl,
  BsListUl,
  BsImageFill,
  BsImages,
} from "react-icons/bs";

import Button from "./Button";
import { FiTrash2 } from "react-icons/fi";
import { toast } from "react-toastify";
import { getFocusedEditor } from "../EditorUtils";
import DropdownOptions from "../../common/DropdownOptions";
import InsertLink from "../Link/InsertLink";
import type { linkOption } from "../Link/LinkForm";
import EmbedYoutube from "./EmbedYoutube";
import EmbedFacebookReels from "./EmbedFacebookReels";
import EmbedCloudinaryVideo from "./EmbedCloudinaryVideo";
import EmbedImage from "./EmbedImage";
import InsertTable from "./InsertTable";
import FindReplace from "./FindReplace";
import InsertCTA from "./InsertCTA";

interface Props {
  editor: Editor | null;
  onOpenImageClick?(): void;
  onOpenGalleryClick?(): void;
  onOpenR2ModalClick?(): void;
  onDropdownToggle?(isOpen: boolean): void;
}

const ToolBar: FC<Props> = ({
  editor,
  onOpenImageClick,
  onOpenGalleryClick,
  onOpenR2ModalClick,
  onDropdownToggle,
}): JSX.Element | null => {
  const [textColor, setTextColor] = useState<string>("#000000");
  // Track heading level reactively so toolbar re-renders on selection change
  const [activeHeadingLevel, setActiveHeadingLevel] = useState<number | null>(null);
  const [isImageActive, setIsImageActive] = useState<boolean>(false);
  const [selectedCloudinaryVideo, setSelectedCloudinaryVideo] = useState<{
    src?: string;
    aspectRatio?: "square" | "vertical" | "horizontal";
  } | null>(null);

  useEffect(() => {
    if (!editor) return;

    const checkImage = () => {
      setIsImageActive(editor.isActive("image"));
    };

    editor.on("selectionUpdate", checkImage);
    editor.on("transaction", checkImage);
    checkImage();

    return () => {
      editor.off("selectionUpdate", checkImage);
      editor.off("transaction", checkImage);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    const updateHeading = () => {
      if (editor.isActive("heading", { level: 1 })) setActiveHeadingLevel(1);
      else if (editor.isActive("heading", { level: 2 })) setActiveHeadingLevel(2);
      else if (editor.isActive("heading", { level: 3 })) setActiveHeadingLevel(3);
      else setActiveHeadingLevel(null);
    };

    editor.on("selectionUpdate", updateHeading);
    editor.on("transaction", updateHeading);

    // Run once immediately
    updateHeading();

    return () => {
      editor.off("selectionUpdate", updateHeading);
      editor.off("transaction", updateHeading);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) {
      setSelectedCloudinaryVideo(null);
      return;
    }

    const syncSelectedVideo = () => {
      setSelectedCloudinaryVideo(
        editor.isActive("cloudinaryVideo")
          ? (editor.getAttributes("cloudinaryVideo") as {
              src?: string;
              aspectRatio?: "square" | "vertical" | "horizontal";
            })
          : null
      );
    };

    editor.on("selectionUpdate", syncSelectedVideo);
    syncSelectedVideo();
    return () => {
      editor.off("selectionUpdate", syncSelectedVideo);
    };
  }, [editor]);

  const handleTextColorChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!editor) return;

    const selectedColor = event.target.value;
    setTextColor(selectedColor);
    getFocusedEditor(editor).setColor(selectedColor).run();
  };

  const options = [
    {
      label: "Đoạn văn",
      onClick: () => {
        if (!editor) return;
        getFocusedEditor(editor).setParagraph().run();
      },
    },
    {
      label: "Tiêu đề 1",
      onClick: () => {
        if (!editor) return;
        getFocusedEditor(editor).toggleHeading({ level: 1 }).run();
      },
    },
    {
      label: "Tiêu đề 2",
      onClick: () => {
        if (!editor) return;
        getFocusedEditor(editor).toggleHeading({ level: 2 }).run();
      },
    },
    {
      label: "Tiêu đề 3",
      onClick: () => {
        if (!editor) return;
        getFocusedEditor(editor).toggleHeading({ level: 3 }).run();
      },
    },
  ];

  const getLabel = (): string => {
    if (activeHeadingLevel === 1) return "Tiêu đề 1";
    if (activeHeadingLevel === 2) return "Tiêu đề 2";
    if (activeHeadingLevel === 3) return "Tiêu đề 3";
    return "Đoạn văn";
  };


  const handleLinkSubmit = ({ url, openInNewTab }: linkOption) => {
    if (!editor) return;

    const { commands } = editor;
    commands.setLink(getEditorLinkAttributes(url, openInNewTab));
  };

  const handleEmbedYoutube = (url: string) => {
    if (!editor) return;

    editor.chain().focus().setYoutubeVideo({ src: url }).run();
  };

  const handleEmbedFacebookReels = (url: string) => {
    if (!editor) return;

    // Normalize Facebook Reels URL
    let normalizedUrl = url.trim();

    // Ensure URL is a valid Facebook URL
    if (!normalizedUrl.includes('facebook.com')) {
      alert('Vui lòng nhập URL Facebook Reels hợp lệ');
      return;
    }

    // Convert Facebook Reels URL to embed format
    // Facebook Reels URL format: 
    // - https://www.facebook.com/reel/{id}
    // - https://www.facebook.com/{username}/reels/{id}
    // - https://fb.watch/{id}
    // Embed format: https://www.facebook.com/plugins/video.php?href={encoded_url}
    const encodedUrl = encodeURIComponent(normalizedUrl);
    const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodedUrl}&show_text=false&width=500&height=281`;

    // Insert iframe HTML with responsive design
    const iframeHtml = `<div class="facebook-reel-embed" style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; max-width: 100%; margin: 20px 0; background: #000;">
      <iframe 
        src="${embedUrl}" 
        style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: none;" 
        scrolling="no" 
        allowtransparency="true" 
        allow="encrypted-media; autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
        allowFullScreen="true"
        loading="lazy">
      </iframe>
    </div>`;

    editor.chain().focus().insertContent(iframeHtml).run();
  };

  const handleEmbedImage = (url: string, alt?: string, showCaption: boolean = false) => {
    if (!editor) return;

    // Thêm data attribute để lưu thông tin hiển thị caption
    const imageAttrs: any = {
      src: url,
      alt: alt || "",
    };

    // Thêm data attribute để đánh dấu có hiển thị caption hay không
    if (showCaption && alt) {
      imageAttrs['data-show-caption'] = 'true';
    } else {
      imageAttrs['data-show-caption'] = 'false';
    }

    // Lưu vị trí hiện tại trước khi chèn
    const { state } = editor;
    const { selection } = state;
    const insertPos = selection.from;

    // Chèn ảnh
    editor.chain()
      .focus()
      .setImage(imageAttrs)
      .run();

    // Tìm và chọn ảnh vừa chèn ngay sau khi chèn
    // Sử dụng requestAnimationFrame để đợi DOM được cập nhật
    requestAnimationFrame(() => {
      if (!editor) return;

      const { state: newState } = editor;
      const { doc } = newState;

      // Tìm node ảnh vừa chèn ở vị trí insertPos hoặc gần đó
      let imagePos = -1;
      doc.descendants((node, pos) => {
        if (node.type.name === 'image' && node.attrs.src === url) {
          // Tìm ảnh gần với vị trí chèn nhất
          if (imagePos === -1 || Math.abs(pos - insertPos) < Math.abs(imagePos - insertPos)) {
            imagePos = pos;
          }
        }
      });

      // Nếu tìm thấy ảnh, chọn nó
      if (imagePos >= 0) {
        editor.chain()
          .setNodeSelection(imagePos)
          .run();
      }
    });
  };

  const handleEmbedCloudinaryVideo = (video: {
    src: string;
    name?: string;
    aspectRatio?: "square" | "vertical" | "horizontal";
  }) => {
    if (!editor) return;

    const options = {
      src: video.src,
      title: video.name || "Video BT Academy",
      aspectRatio: video.aspectRatio || "horizontal",
    };

    if (selectedCloudinaryVideo) {
      (editor.chain().focus() as any).updateAttributes("cloudinaryVideo", options).run();
      return;
    }

    (editor.chain().focus() as any).setCloudinaryVideo(options).run();
  };

  const Head = () => {
    return (
      <div className="flex items-center gap-1 text-gray-700 dark:text-gray-300">
        <span className="text-sm">{getLabel()}</span>
        <AiFillCaretDown size={12} />
      </div>
    );
  };

  // Early return after all hooks
  if (!editor) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 p-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
      {/* Text Formatting Group */}
      <div className="flex items-center gap-1 flex-wrap">
        <DropdownOptions options={options} head={<Head />} onToggle={onDropdownToggle} />

        <div className="h-4 w-[1px] bg-gray-300 dark:bg-gray-600 mx-1" />

        <Button
          active={editor.isActive("bold")}
          onClick={() => getFocusedEditor(editor).toggleBold().run()}
        >
          <BsTypeBold />
        </Button>

        <Button
          active={editor.isActive("italic")}
          onClick={() => getFocusedEditor(editor).toggleItalic().run()}
        >
          <BsTypeItalic />
        </Button>

        <Button
          active={editor.isActive("underline")}
          onClick={() => getFocusedEditor(editor).toggleUnderline().run()}
        >
          <BsTypeUnderline />
        </Button>

        <Button
          active={editor.isActive("strike")}
          onClick={() => getFocusedEditor(editor).toggleStrike().run()}
        >
          <BsTypeStrikethrough />
        </Button>

        {/* Color Picker */}
        <div className="flex items-center gap-1 ml-1">
          <span className="text-xs text-gray-600 dark:text-gray-400 hidden sm:inline">Màu:</span>
          <input
            type="color"
            value={textColor}
            onChange={handleTextColorChange}
            title="Chọn màu chữ"
            className="w-6 h-6 p-0 border border-gray-300 dark:border-gray-600 rounded cursor-pointer"
          />
        </div>
      </div>

      {/* Alignment Group */}
      <div className="flex items-center gap-1 flex-wrap">
        <div className="h-4 w-[1px] bg-gray-300 dark:bg-gray-600 mx-1" />

        <Button
          active={editor.isActive({ textAlign: "left" })}
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
        >
          <MdFormatAlignLeft />
        </Button>

        <Button
          active={editor.isActive({ textAlign: "center" })}
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
        >
          <MdFormatAlignCenter />
        </Button>

        <Button
          active={editor.isActive({ textAlign: "right" })}
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
        >
          <MdFormatAlignRight />
        </Button>
      </div>

      {/* Media & Tools Group */}
      <div className="flex items-center gap-1 flex-wrap">
        <div className="h-4 w-[1px] bg-gray-300 dark:bg-gray-600 mx-1" />
        <EmbedYoutube onSubmit={handleEmbedYoutube} onToggle={onDropdownToggle} />
        <EmbedFacebookReels onSubmit={handleEmbedFacebookReels} />
        <EmbedCloudinaryVideo
          onSubmit={handleEmbedCloudinaryVideo}
          onToggle={onDropdownToggle}
          selectedVideo={selectedCloudinaryVideo}
          centered
        />
        <EmbedImage onSubmit={handleEmbedImage} />
        <Button onClick={onOpenImageClick} title="Chèn một ảnh (Cloudinary)">
          <BsImageFill />
        </Button>
        {onOpenR2ModalClick && (
          <Button onClick={onOpenR2ModalClick}>
            <div className="flex items-center gap-0.5 text-orange-600 dark:text-orange-400 font-semibold" title="Kho ảnh Cloudflare R2">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
              </svg>
              <span className="text-[10px] font-bold tracking-tight">R2</span>
            </div>
          </Button>
        )}
        <Button onClick={onOpenGalleryClick} title="Chèn gallery ảnh">
          <BsImages />
        </Button>
        <InsertTable editor={editor} />
        <InsertLink onSubmit={handleLinkSubmit} onToggle={onDropdownToggle} />
        <FindReplace editor={editor} onToggle={onDropdownToggle} />
        <InsertCTA editor={editor} onToggle={onDropdownToggle} />

        {/* Nút Xóa ảnh đã chọn (xuất hiện khi nhấp chọn bất kỳ ảnh nào trong nội dung) */}
        {isImageActive && (
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().deleteSelection().run();
              setIsImageActive(false);
              toast.success("Đã xóa ảnh được chọn!");
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold shadow-xs transition-colors cursor-pointer ml-1 animate-in fade-in"
            title="Xóa ảnh đang chọn khỏi bài viết"
          >
            <FiTrash2 size={13} />
            <span>Xóa ảnh đã chọn</span>
          </button>
        )}
      </div>
      {/* Content Formatting Group */}
      <div className="flex items-center gap-1 flex-wrap">
        <div className="h-4 w-[1px] bg-gray-300 dark:bg-gray-600 mx-1" />

        <Button
          active={editor.isActive("blockquote")}
          onClick={() => getFocusedEditor(editor).toggleBlockquote().run()}
        >
          <RiDoubleQuotesL />
        </Button>

        <Button
          active={editor.isActive("code")}
          onClick={() => getFocusedEditor(editor).toggleCode().run()}
        >
          <BsCode />
        </Button>

        <Button
          active={editor.isActive("codeBlock")}
          onClick={() => getFocusedEditor(editor).toggleCodeBlock().run()}
        >
          <BsBraces />
        </Button>


        <Button
          active={editor.isActive("orderedList")}
          onClick={() => getFocusedEditor(editor).toggleOrderedList().run()}
        >
          <BsListOl />
        </Button>

        <Button
          active={editor.isActive("bulletList")}
          onClick={() => getFocusedEditor(editor).toggleBulletList().run()}
        >
          <BsListUl />
        </Button>

      </div>

    </div>
  );
};

export default ToolBar;
