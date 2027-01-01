import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { SinglePost } from "@/components/social/single-post";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getPosts } from "@/lib/social/posts";

export const metadata: Metadata = { title: "Post" };

export default async function PostPage({ params }: { params: Promise<{ postId: string }> }) {
  const viewer = await getCurrentProfile();
  if (!viewer) redirect("/login");
  const [post] = await getPosts(viewer.id, [(await params).postId]);
  if (!post) notFound();
  return <div className="mx-auto max-w-xl"><SinglePost post={post} /></div>;
}
