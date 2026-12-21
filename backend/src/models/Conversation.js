import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, default: '' },
    reasoning: { type: String, default: '' },
    model: { type: String, default: '' },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    ownerId: { type: String, required: true, index: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 80, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    model: { type: String, required: true, trim: true },
    messages: { type: [messageSchema], default: [] },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

conversationSchema.index({ ownerId: 1, updatedAt: -1 });

export const ConversationModel =
  mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
