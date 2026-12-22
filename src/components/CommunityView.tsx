import { useState } from 'react';
import { Flag, Heart, MessageSquare, Play, Send, UserPlus } from 'lucide-react';
import type { Artist, CommentItem, CommunityPost, ReportItem, Track } from '../types/sonara';
import { ArtworkTile } from './ArtworkTile';

interface CommunityViewProps {
  artists: Artist[];
  tracks: Track[];
  posts: CommunityPost[];
  comments: CommentItem[];
  followedArtistIds: string[];
  currentUserName: string;
  onToggleFollow: (artistId: string) => void;
  onPlayTrack: (track: Track) => void;
  onCreatePost: (body: string, trackId?: string) => void;
  onCreateComment: (trackId: string, body: string) => void;
  onSubmitReport: (report: Omit<ReportItem, 'id' | 'createdAtLabel' | 'status'>) => void;
}

export function CommunityView({
  artists,
  tracks,
  posts,
  comments,
  followedArtistIds,
  currentUserName,
  onToggleFollow,
  onPlayTrack,
  onCreatePost,
  onCreateComment,
  onSubmitReport,
}: CommunityViewProps) {
  const [postBody, setPostBody] = useState('');
  const [postTrackId, setPostTrackId] = useState('');
  const [selectedTrackForComment, setSelectedTrackForComment] = useState(tracks[0]?.id || '');
  const [commentBody, setCommentBody] = useState('');
  const [reportTarget, setReportTarget] = useState<{ id: string; title: string } | null>(null);
  const [reportReason, setReportReason] = useState('');

  const handlePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postBody.trim()) return;
    onCreatePost(postBody.trim(), postTrackId || undefined);
    setPostBody('');
    setPostTrackId('');
  };

  const handleComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim() || !selectedTrackForComment) return;
    onCreateComment(selectedTrackForComment, commentBody.trim());
    setCommentBody('');
  };

  const trackComments = comments.filter((c) => c.trackId === selectedTrackForComment);

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Community</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Follow independent creators, join track discussions, share updates, and report copyright concerns.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Creator Feed */}
        <div className="lg:col-span-7 space-y-5">
          <form
            onSubmit={handlePost}
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4 space-y-3"
          >
            <textarea
              rows={2}
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder={`Share a studio note or recommendation as ${currentUserName}...`}
              className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                value={postTrackId}
                onChange={(e) => setPostTrackId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-1.5 text-xs"
              >
                <option value="">Attach a track (optional)</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {t.artistName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
              >
                <Send className="h-3.5 w-3.5" />
                Post Update
              </button>
            </div>
          </form>

          <div className="space-y-4">
            {posts.map((post) => {
              const linked = tracks.find((t) => t.id === post.trackId);
              return (
                <article
                  key={post.id}
                  className="sonara-card-lift sonara-fade-up rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{post.authorName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {post.handle} · {post.authorRole} · {post.createdAtLabel}
                      </div>
                    </div>
                    <button
                      onClick={() => setReportTarget({ id: post.id, title: `Post by ${post.authorName}` })}
                      aria-label="Report post"
                      className="text-slate-400 hover:text-amber-500 p-1"
                      title="Report content"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{post.body}</p>
                  {linked && (
                    <button
                      onClick={() => onPlayTrack(linked)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#090910] hover:border-blue-500/40 text-left"
                    >
                      <ArtworkTile
                        src={linked.coverUrl}
                        alt={linked.title}
                        gradient={linked.accentGradient}
                        className="h-10 w-10 rounded-md shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{linked.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{linked.artistName}</div>
                      </div>
                      <Play className="h-4 w-4 text-blue-500 shrink-0" />
                    </button>
                  )}
                  <div className="flex items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Heart className="h-3.5 w-3.5" />
                      {post.likes}
                    </span>
                    <button
                      onClick={() => linked && setSelectedTrackForComment(linked.id)}
                      className="inline-flex items-center gap-1 hover:text-blue-500"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Discuss
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Right: Track Comments & Independent Artists */}
        <div className="lg:col-span-5 space-y-6">
          {/* Independent Artists Directory */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Independent Artists to Follow</h2>
            <div className="space-y-3">
              {artists.filter((a) => a.isIndependent).map((artist) => {
                const isFollowing = followedArtistIds.includes(artist.id);
                return (
                  <div key={artist.id} className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full overflow-hidden shrink-0 border border-slate-200 dark:border-white/10">
                      <ArtworkTile
                        src={artist.avatarUrl}
                        alt={artist.name}
                        gradient={artist.gradient}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{artist.name}</div>
                      <div className="text-xs text-slate-500 truncate">{artist.genres.join(' · ')}</div>
                    </div>
                    <button
                      onClick={() => onToggleFollow(artist.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                        isFollowing
                          ? 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                          : 'bg-blue-600 hover:bg-blue-500 text-white'
                      }`}
                    >
                      <UserPlus className="h-3 w-3" />
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Track Comments */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Track Comments</h2>
            <select
              value={selectedTrackForComment}
              onChange={(e) => setSelectedTrackForComment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs"
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {t.artistName}
                </option>
              ))}
            </select>
            <div className="space-y-2.5 max-h-56 overflow-y-auto">
              {trackComments.length === 0 ? (
                <p className="text-xs text-slate-500">No comments yet. Start the discussion below.</p>
              ) : (
                trackComments.map((c) => (
                  <div key={c.id} className="rounded-lg bg-slate-50 dark:bg-white/[0.03] p-3 text-xs">
                    <div className="flex justify-between text-slate-500 mb-1">
                      <span className="font-medium text-slate-900 dark:text-slate-100">{c.authorName}</span>
                      <span>{c.createdAtLabel}</span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{c.body}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleComment} className="flex gap-2">
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Write a comment..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f18] p-6 space-y-4">
            <h3 className="text-base font-semibold">Report Content or Copyright Issue</h3>
            <p className="text-xs text-slate-500">Target: {reportTarget.title}</p>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the copyright claim or moderation concern..."
              className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (reportReason.trim().length < 3) return;
                  onSubmitReport({
                    reporterId: 'current_user',
                    targetType: 'copyright',
                    targetId: reportTarget.id,
                    targetTitle: reportTarget.title,
                    reason: reportReason.trim(),
                  });
                  setReportReason('');
                  setReportTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
