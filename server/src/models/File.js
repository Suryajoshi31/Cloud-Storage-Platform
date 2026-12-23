import mongoose from 'mongoose';

const sharedWithSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    permission: {
      type: String,
      enum: ['view', 'edit'],
      default: 'view',
    },
    sharedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const fileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    originalName: {
      type: String,
      required: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    folder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Folder',
      default: null,
      index: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    extension: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      enum: ['image', 'video', 'audio', 'document', 'code', 'archive', 'other'],
      default: 'other',
      index: true,
    },
    size: {
      type: Number,
      required: true,
      min: 0,
    },
    s3Key: {
      type: String,
      required: true,
      unique: true,
    },
    storageDriver: {
      type: String,
      enum: ['s3', 'local'],
      default: 'local',
    },
    checksum: {
      type: String,
      default: '',
    },
    tags: {
      type: [String],
      default: [],
    },
    isStarred: {
      type: Boolean,
      default: false,
    },
    isTrashed: {
      type: Boolean,
      default: false,
      index: true,
    },
    trashedAt: {
      type: Date,
      default: null,
    },
    sharedWith: {
      type: [sharedWithSchema],
      default: [],
    },
    downloadCount: {
      type: Number,
      default: 0,
    },
    lastAccessedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

fileSchema.index({ owner: 1, folder: 1, isTrashed: 1 });
fileSchema.index({ 'sharedWith.user': 1, isTrashed: 1 });

export default mongoose.model('File', fileSchema);
