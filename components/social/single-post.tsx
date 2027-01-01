"use client";

import { useRouter } from "next/navigation";

import type { Post } from "@/lib/social/types";
import { PostCard } from "./post-card";

export function SinglePost({ post }: { post: Post }) {
  const router = useRouter();
  return <PostCard post={post} full onGone={() => router.push("/dashboard/people")} />;
}
