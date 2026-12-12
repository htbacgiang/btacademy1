import {
  GetServerSideProps,
  NextPage,
} from "next";
import React, { useMemo } from "react";
import parse from "html-react-parser";
import { normalizeInternalLinkAttributes } from "../utils/internalLinks";
import DefaultLayout from "../components/layout/DefaultLayout";
import db from "../utils/db";
import Post from "../models/Post";
import Share from "../components/common/Share";
import Link from "next/link";
import Image from "next/image";
import { trimText, extractHeadingsAndInjectIds } from "../utils/helper";
import { TableOfContents } from "../components/common/TableOfContents";

type PostData = {
  id: string;
  title: string;
  content: string;
  meta: string;
  tags: string[];
  slug: string;
  thumbnail: string;
  createdAt: string;
  category: string;
  recentPosts: {
    id: string;
    title: string;
    slug: string;
    category: string;
    thumbnail?: string;
    createdAt: string;
    isDirectPost?: boolean;
  }[];
};

type Props = {
  post: PostData;
};

const host = "https://btacademy.com.vn";

const DirectPost: NextPage<Props> = ({ post }) => {
  const { title, content, slug, thumbnail, category, createdAt, recentPosts } = post;

  const { processedHtml, headings } = useMemo(() => {
    return extractHeadingsAndInjectIds(content);
  }, [content]);

  return (
    <DefaultLayout>
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row">
          {/* Main Content - 75% width on md and up */}
          <div className="w-full md:w-3/4 pr-0 md:pr-8 mb-4 md:mb-0">
            <div className="md:pb-20 pb-6 container mx-auto mt-[60px] sm:mt-[91px]">
              {/* Breadcrumb */}
              <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-2 text-sm text-gray-500 mb-4">
                <Link href="/" className="hover:text-green-600 transition-colors whitespace-nowrap">
                  Trang chủ
                </Link>
                <span className="text-gray-400 text-xs">›</span>
                <span className="text-gray-800 font-medium truncate max-w-xs sm:max-w-md md:max-w-xl" aria-current="page" title={title}>
                  {title}
                </span>
              </nav>

              {/* Tiêu đề bài viết */}
              <h1 className="md:text-3xl text-xl font-bold text-primary-dark dark:text-primary">
                {title}
              </h1>
              <div className="mt-2 mb-2">
                <Share url={`${host}/${slug}`} />
              </div>
              <div className="mt-2 uppercase text-green-800 font-xl">
                <b>{category}</b>
              </div>
              {/* Article Content */}
              <div className="blog prose prose-lg dark:prose-invert w-full [&_img]:mx-auto">
                <style jsx>{`
                  .blog img {
                    display: block;
                    margin: 1.5em auto;
                  }
                  .blog figure {
                    margin: 1.5em 0;
                    text-align: center;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                  }
                  .blog figure img {
                    display: block;
                    margin: 0 auto;
                  }
                  .blog figcaption {
                    margin-top: 0.5em;
                    font-size: 0.875em;
                    color: #6b7280;
                    font-style: italic;
                    text-align: center;
                    width: 100%;
                    max-width: 100%;
                  }
                  .dark .blog figcaption {
                    color: #9ca3af;
                  }
                  .blog :global(table) {
                    display: block;
                    overflow-x: auto;
                    -webkit-overflow-scrolling: touch;
                    max-width: 100%;
                    width: max-content !important;
                    margin: 1.5em auto !important;
                    border-collapse: collapse;
                    border: 1px solid #d1d5db;
                  }
                  .blog :global(td),
                  .blog :global(th) {
                    padding: 0.5em 0.5em;
                    border: 1px solid #d1d5db;
                    text-align: left;
                    vertical-align: top;
                  }
                  .blog :global(th) {
                    background-color: #f3f4f6;
                    font-weight: 600;
                  }
                  .blog :global(td p),
                  .blog :global(th p) {
                    text-align: left !important;
                    margin: 0;
                  }
                `}</style>
                <TableOfContents headings={headings} />
                {parse(processedHtml, {
                  replace(domNode: any) {
                    if (domNode.type === "tag" && domNode.name === "a") {
                      normalizeInternalLinkAttributes(domNode.attribs);
                    }
                  },
                })}
              </div>
            </div>
          </div>

          {/* Recent Posts Section - 25% width on md and up */}
          <div className="w-full md:w-1/4 px-0.5 md:mt-[91px] mt-10">
            <div className="pt-5">
              <p className="text-3xl font-semibold text-primary-dark dark:text-primary p-2 mb-4">
                Bài viết gần đây
              </p>
              <div className="flex flex-col space-y-4">
                {recentPosts.slice(0, 5).map((p) => (
                  <Link
                    key={p.slug}
                    href={p.isDirectPost ? `/${p.slug}` : `/bai-viet/${p.slug}`}
                    legacyBehavior
                  >
                    <a className="flex space-x-3 w-full">
                      {p.thumbnail && (
                        <Image
                          src={p.thumbnail}
                          alt={`Thumbnail for ${p.title}`}
                          width={80}
                          height={80}
                          className="w-20 h-20 object-cover rounded"
                        />
                      )}
                      <div className="flex flex-col flex-1">
                        <span className="text-base font-bold text-gray-800">
                          {p.title}
                        </span>
                        <div className="text-base flex items-center mt-1 gap-2">
                          <span className="text-orange-700">
                            <svg
                              className="w-4 h-4 mr-1"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                              ></path>
                            </svg>
                          </span>
                          <span>
                            {new Date(p.createdAt).toLocaleDateString("vi-VN", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            }).replace("tháng ", "Tháng ")}
                          </span>
                        </div>
                      </div>
                    </a>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </DefaultLayout>
  );
};

export default DirectPost;

export const getServerSideProps: GetServerSideProps<
  { post: PostData },
  { slug: string }
> = async ({ params }) => {
  try {
    await db.connectDb();

    const notDeletedAndNotDraftFilter = {
      isDraft: { $ne: true },
      $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
    };

    const post = await Post.findOne({
      slug: params?.slug,
      isDirectPost: true,
      ...notDeletedAndNotDraftFilter,
    });
    if (!post) {
      return { notFound: true };
    }

    const posts = await Post.find({
      _id: { $ne: post._id },
      ...notDeletedAndNotDraftFilter,
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("slug title thumbnail category createdAt isDirectPost");

    const recentPosts = posts.map((p) => ({
      id: p._id.toString(),
      title: p.title,
      slug: p.slug,
      category: p.category || "Uncategorized",
      thumbnail: p.thumbnail?.url,
      createdAt: p.createdAt.toString(),
      isDirectPost: p.isDirectPost || false,
    }));

    const { _id, title, content, meta, slug, tags, thumbnail, category, createdAt } = post;

    const postData: PostData = {
      id: _id.toString(),
      title,
      content,
      meta,
      slug,
      tags,
      category,
      thumbnail: thumbnail?.url || "",
      createdAt: createdAt.toString(),
      recentPosts,
    };

    return {
      props: {
        post: postData,
      },
    };
  } catch (error) {
    console.error("Error in getServerSideProps (direct post):", error);
    return { notFound: true };
  }
};
