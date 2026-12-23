import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'login',
        'register',
        'upload',
        'download',
        'create_folder',
        'rename',
        'move',
        'trash',
        'restore',
        'purge',
        'share_user',
        'unshare_user',
        'create_link',
        'revoke_link',
        'admin_action',
      ],
    },
    targetType: {
      type: String,
      enum: ['file', 'folder', 'share', 'user', 'system'],
      default: 'file',
    },
    targetName: {
      type: String,
      default: '',
    },
    details: {
      type: String,
      default: '',
    },
    device: {
      type: String,
      default: '',
    },
    ip: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

activityLogSchema.index({ createdAt: -1 });

export default mongoose.model('ActivityLog', activityLogSchema);
