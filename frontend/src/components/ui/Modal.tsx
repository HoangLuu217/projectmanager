type ModalProps = {
	title: string;
	message: string;
	onClose: () => void;
	actionLabel?: string;
	onConfirm?: () => void;
	confirmLabel?: string;
	cancelLabel?: string;
	tone?: 'default' | 'danger';
};

export const Modal = ({
	title,
	message,
	onClose,
	actionLabel = 'OK',
	onConfirm,
	confirmLabel = 'Confirm',
	cancelLabel = 'Cancel',
	tone = 'default',
}: ModalProps) => {
	return (
		<div className="modal-overlay" onClick={onClose}>
			<div
				className="notification-modal notification-modal--simple"
				onClick={(event) => event.stopPropagation()}
			>
				<div className="notification-modal__header">
					<h3>{title}</h3>
				</div>
				<p className="notification-modal__content">{message}</p>
				<div className="notification-modal__actions">
					{onConfirm ? (
						<>
							<button type="button" className="btn btn-secondary" onClick={onClose}>
								{cancelLabel}
							</button>
							<button
								type="button"
								className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
								onClick={onConfirm}
							>
								{confirmLabel}
							</button>
						</>
					) : (
						<button type="button" className="btn btn-primary" onClick={onClose}>
							{actionLabel}
						</button>
					)}
				</div>
			</div>
		</div>
	);
};
