import { Types } from "mongoose";

export interface IUser {
  _id?: Types.ObjectId;
  past_id?: string;
  firstName: string;
  lastName: string;
  userRole: string;
  credit: number;
  memorableLimit: number;
  messageLimit: number;
  imageLimit: number;
  email: string;
  password: string;
  profileImage: Types.ObjectId;
  deviceId: string;
  deviceType: string;
  firebaseUserId: string;
  isGuestLogin: boolean;
  isGoogleLogin: boolean;
  isAppleLogin: boolean;
  isSubscribe: boolean;
  isFeedback: boolean;
  isModelTrackingActive: boolean;
  planType: string;
  expireTime: string;
  createdAt?: Date;
  updatedAt?: Date;
}

// export interface IChatSessions {
//   _id?: Types.ObjectId;
//   createdBy: Types.ObjectId;
//   subCategoryId: Types.ObjectId;
//   firstMessage: string;
//   type: string;
//   title: string;
//   // imageUrl: string;
//   isBookMarked: boolean;
//   createdAt: Date;
//   updatedAt: Date;
// }

export interface IImage {
  _id?: Types.ObjectId;
  user: Types.ObjectId;
  description?: string;
  title?: string;
  url: string;
  userText: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IProfileImage {
  _id?: Types.ObjectId;
  user: Types.ObjectId;
  url?: string;
  bgImage?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IFeedback {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  comment: string;
  location?: string;
  ipAddress?: string;
  feedbackGiven?: boolean;
  emoji?: string;
  option1?: string;
  option2?: string;
  option3?: string;
  option4?: string;
  buildNumber?: string;
  deviceId?: string;
  deviceVersion?: string;
  appVersion?: string;
  deviceName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IFCMToken {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  fcmToken: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Isubscription {
  _id?: Types.ObjectId;
  trial?: number;
  receiptId?: string;
  userId?: Types.ObjectId;
  data?: string;
  deviceId?: string;
  appType?: string;
  price?: string;
  store?: string;
  purchase?: string;
  expiredTime?: string;
  subscriptionType?: string;
  originalTransactionId?: string;
  detail?: object;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ISession {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  type: string;
  embeddings?: number[];
  newsId?: Types.ObjectId;
  gptId?: Types.ObjectId;
  isTempChat?: boolean;
  lastMessage?: string;
  isWebSearch?: boolean;
  lastResId?: string;
  lastResProvider?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IMessage {
  _id?: Types.ObjectId;
  sessionId: Types.ObjectId;
  senderId: Types.ObjectId;
  role: string;
  message: string;
  thoughts?: string;
  webUrls?: any[]; // Gemini: {uri, title}; Perplexity: URL strings
  imageUrl: string[];
  isLike?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IGPTs {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  imageUrl: string;
  name: string;
  description?: string;
  instructions?: string;
  conversationStarters: string[];
  knowledgeFiles: string[];
  recommendedModel?: string;
  capabilities: {
    codeInterpreter: boolean;
    webSearch: boolean;
    dalleImages: boolean;
    canvas: boolean;
  };
  createdBy?: string;
  category?: string;
  ratings?: number;
  reviewCount?: number;
  ranking?: number;
  conversationCount?: number;
  isRattingAndReview?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IRatingsAndReviews {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  gptId: Types.ObjectId;
  rating: number;
  review: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IProject {
  _id?: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  svg: string;
  svgColour: string;
  sessionIds: Types.ObjectId[];
  pdf_urls?: string[];
  // embeddedData?: {
  //   sessionId?: Types.ObjectId;
  //   pdf_url?: string;
  //   chunks: { text?: string; embedding?: number[]; order?: number }[];
  // }[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IAiModelList {
  _id?: string;
  title: string;
  description: string;
  modelName: string;
  url: string;
  isImageUpload: boolean;
  isModelLock: boolean;
  isActive: boolean;
  sequence: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ITemplate {
  _id?: string;
  title: string;
  prompt: string;
  url: string;
  type: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IEmbeddingChunk {
  _id?: Types.ObjectId;
  projectId?: Types.ObjectId;
  sessionId?: Types.ObjectId;
  pdf_url?: string;
  text: string;
  embedding: number[];
  order?: number;
}

export interface IArchivedSession {
  _id?: Types.ObjectId;
  sessionId: Types.ObjectId[];
  userId: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IModelTracking {
  _id?: Types.ObjectId;
  model: string;
  userId: Types.ObjectId;
  count: number;
}
