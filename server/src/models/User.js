import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true },
    deviceName: { type: String, default: 'Unknown Device' },
    browser: { type: String, default: 'Web Browser' },
    os: { type: String, default: 'Unknown OS' },
    ip: { type: String, default: '' },
    lastActiveAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
    storageQuotaBytes: {
      type: Number,
      default: () => Number(process.env.DEFAULT_QUOTA_BYTES) || 1073741824, // 1 GB
    },
    storageUsedBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    avatarColor: {
      type: String,
      default: '#D95D39',
    },
    sessions: {
      type: [sessionSchema],
      default: [],
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    storageQuotaBytes: this.storageQuotaBytes,
    storageUsedBytes: this.storageUsedBytes,
    avatarColor: this.avatarColor,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

export default mongoose.model('User', userSchema);
