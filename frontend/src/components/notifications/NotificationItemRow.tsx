import { Link } from 'react-router-dom';
import {
  parseInvitationReceivedRef,
  parseJoinRequestRef,
  type NotificationItem,
} from '../../services/notification.service';

type JoinBusy = { invitationId: number; action: 'approve' | 'reject' } | null;

type NotificationItemRowProps = {
  item: NotificationItem;
  expanded: boolean;
  onActivate: (item: NotificationItem) => void;
  joinBusy: JoinBusy;
  onJoinApprove: (item: NotificationItem, invitationId: number) => void;
  onJoinReject: (item: NotificationItem, invitationId: number) => void;
  acceptInviteBusyToken: string | null;
  onAcceptInvite: (item: NotificationItem, token: string) => void;
};

const formatTimeAgo = (isoString: string) => {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  const diffInSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const ranges: Array<{ amount: number; unit: Intl.RelativeTimeFormatUnit }> = [
    { amount: 60, unit: 'second' },
    { amount: 60, unit: 'minute' },
    { amount: 24, unit: 'hour' },
    { amount: 7, unit: 'day' },
    { amount: 4.34524, unit: 'week' },
    { amount: 12, unit: 'month' },
  ];

  let value = diffInSeconds;
  for (const range of ranges) {
    if (Math.abs(value) < range.amount) {
      return rtf.format(value, range.unit);
    }
    value = Math.round(value / range.amount);
  }

  return rtf.format(value, 'year');
};

export const NotificationItemRow = ({
  item,
  expanded,
  onActivate,
  joinBusy,
  onJoinApprove,
  onJoinReject,
  acceptInviteBusyToken,
  onAcceptInvite,
}: NotificationItemRowProps) => {
  const inviteParsed =
    item.type === 'INVITATION_RECEIVED' ? parseInvitationReceivedRef(item.ref_id) : null;
  const inviteToken = inviteParsed?.token ?? null;
  const inviteProjectId = inviteParsed?.projectId;

  const joinRef = item.type === 'JOIN_REQUEST' ? parseJoinRequestRef(item.ref_id) : null;
  const canInlineJoin = joinRef && 'invitationId' in joinRef && joinRef.invitationId > 0;
  const legacyProjectLink =
    joinRef && 'projectId' in joinRef && joinRef.projectId > 0 ? joinRef.projectId : null;

  const acceptingThisInvite = inviteToken != null && acceptInviteBusyToken === inviteToken;

  const titleNode =
    item.type === 'INVITATION_RECEIVED' && inviteProjectId != null ? (
      <Link
        to={`/projects/${inviteProjectId}`}
        className="notification-row__title-link"
        onClick={(e) => e.stopPropagation()}
      >
        {item.title}
      </Link>
    ) : (
      item.title
    );

  return (
    <article
      className={`notification-row${item.is_read ? '' : ' unread'}${expanded ? ' active' : ''}`}
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      onClick={() => onActivate(item)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onActivate(item);
        }
      }}
    >
      <div className="notification-row__content">
        <strong>{titleNode}</strong>
        <span title={new Date(item.created_at).toLocaleString('en-US')}>
          {formatTimeAgo(item.created_at)}
        </span>
      </div>
      {!item.is_read && <span className="notification-unread-dot" aria-hidden="true" />}
      {canInlineJoin && (
        <div
          className="notification-row__join"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(joinBusy) || Boolean(acceptInviteBusyToken)}
            onClick={() => onJoinApprove(item, joinRef.invitationId)}
          >
            {joinBusy?.invitationId === joinRef.invitationId && joinBusy.action === 'approve'
              ? 'Approving…'
              : 'Approve'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={Boolean(joinBusy) || Boolean(acceptInviteBusyToken)}
            onClick={() => onJoinReject(item, joinRef.invitationId)}
          >
            {joinBusy?.invitationId === joinRef.invitationId && joinBusy.action === 'reject'
              ? 'Rejecting…'
              : 'Reject'}
          </button>
        </div>
      )}
      {item.type === 'JOIN_REQUEST' && legacyProjectLink != null && !canInlineJoin && (
        <div
          className="notification-row__join"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Link className="btn btn-secondary" to={`/projects/${legacyProjectLink}/members`}>
            Review in project members
          </Link>
        </div>
      )}
      {inviteToken && (
        <div
          className="notification-row__join"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(joinBusy) || Boolean(acceptInviteBusyToken)}
            onClick={() => onAcceptInvite(item, inviteToken)}
          >
            {acceptingThisInvite ? 'Joining…' : 'Accept'}
          </button>
        </div>
      )}
      {expanded && (
        <div className="notification-detail">
          <p>{item.content}</p>
        </div>
      )}
    </article>
  );
};
