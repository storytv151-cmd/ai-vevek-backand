import { Response } from "express";
import { Request } from "../types/request.types";
import { StatusCodes } from "http-status-codes";
import {
  distinctNewsData,
  findAllNews,
  findNews,
  updateManyNews,
  updateNews,
} from "../services/news.service";
import {
  createSavedNews,
  deleteSavedNews,
  distinctSavedNewsData,
  findAllSavedNews,
  findSavedNews,
} from "../services/savedNews.service";
import {
  createDislike,
  deleteDislike,
  findAllDislikes,
  findDislike,
} from "../services/dislike.service";
import {
  createSavedNewsFilterSetting,
  findSavedNewsFilterSetting,
  updateSavedNewsFilterSetting,
} from "../services/savedNewsFilterSetting.service";

export const getAllNewsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const country = req.query.country || "All";
    const category = req.query.category || "All";

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    let allNews = await findAllNews({
      query: {
        ...(country == "All" ? {} : { country }),
        ...(category == "All" ? {} : { category: { $in: category } }),
      },
      page,
      limit: limit / 2,
    });

    let otherCountryNews = await findAllNews({
      query: {
        _id: { $in: allNews.map((news) => news._id) },
        ...(country == "All" ? { country: { $ne: country } } : {}),
        ...(category == "All" ? {} : { category: { $in: category } }),
      },
      page,
      limit: limit / 2,
    });

    allNews = [...allNews, ...otherCountryNews];

    if (allNews.length == 0) {
      res.status(StatusCodes.OK).json({
        // header: { countries, category },
        data: [],
        message: "No news found",
      });
      return;
    }

    let allDislikeNews = await findAllDislikes({
      query: {
        user: user._id,
        newsId: { $in: allNews.map((news) => news._id) },
      },
    });
    let allSavedNews = await findAllSavedNews({
      query: {
        user: user._id,
        newsId: { $in: allNews.map((news) => news._id) },
      },
    });

    res.status(StatusCodes.OK).json({
      // header: { countries, category },
      data: allNews.map((news) => ({
        ...news,
        isSaved: allSavedNews.some(
          (saved) => saved.newsId.toString() == news._id.toString()
        ),
        isDislike: allDislikeNews.some(
          (dislike) => dislike.newsId.toString() == news._id.toString()
        ),
      })),
      message: "News fetch successfully",
    });
    if (allNews.length == 0) return;
    await updateManyNews({
      query: { _id: { $in: allNews.map((news) => news._id) } },
      update: { $inc: { impressions: 1 } },
    });
    return;
  } catch (error) {
    console.log("error in getAllNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete memory" });
  }
};

export const headerNewsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const [
      countries,
      //  categories
      categoryFilter,
    ] = await Promise.all([
      distinctNewsData({ query: {}, distinct: "country" }),
      // distinctNewsData({ query: {}, distinct: "category" }),
      findSavedNewsFilterSetting({ query: { user: user._id } }),
    ]);

    // console.log(categories);

    let category = [
      { url: "", name: "for you", isSave: false },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762790975984_business.svg",
        name: "business",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791506446_entertainment.svg",
        name: "entertainment",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791486920_general.svg",
        name: "general",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791179639_health.svg",
        name: "health",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791140745_nation.svg",
        name: "nation",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791116224_science.svg",
        name: "science",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791095475_sports.svg",
        name: "sports",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791523892_technology.svg",
        name: "technology",
        isSave: false,
      },
      {
        url: "https://bitcorpen2.sgp1.cdn.digitaloceanspaces.com/media/1762791009348_world.svg",
        name: "world",
        isSave: false,
      },
    ];

    if (categoryFilter) {
      category = category.map((m) => ({
        ...m,
        isSave: categoryFilter.saved.includes(m.name),
      }));
    }

    res
      .status(StatusCodes.OK)
      .json({ data: { countries, categories: category } });
    return;
  } catch (error) {
    console.log("error in getAllNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete memory" });
  }
};

export const getByIDNewsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const newsID = req.params.id;
    const isChatWithAi = req.query.chatWithAI === "true" ? true : false;

    let news = await findNews({ query: { _id: newsID } });
    if (!news) {
      res.status(StatusCodes.OK).json({ data: null, message: "No news found" });
      return;
    }

    res.status(StatusCodes.OK).json({
      data: news,
      message: "News fetch successfully",
    });
    if (isChatWithAi) return;
    await updateNews({
      query: { _id: newsID },
      update: { $inc: { clicks: 1 } },
    });
    return;
  } catch (error) {
    console.log("error in getAllNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete memory" });
  }
};

export const getByIdNewsForInternalController = async (
  req: Request,
  res: Response
) => {
  try {
    const newsID = req.params.id;

    let news = await findNews({ query: { _id: newsID } });
    if (!news) {
      res.status(StatusCodes.OK).json({ data: null, message: "No news found" });
      return;
    }

    res.status(StatusCodes.OK).json({
      data: news,
      message: "News fetch successfully",
    });
    return;
  } catch (error) {
    console.log("error in getAllNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete memory" });
  }
};

export const saveNewsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    const newsID = req.params.id as any;

    let checkSavedNews = await findSavedNews({ query: { newsId: newsID } });
    let message = "";
    if (!checkSavedNews) {
      await createSavedNews({ user: user._id, newsId: newsID });
      message = "News saved successfully.";
    } else {
      await deleteSavedNews({ query: { newsId: newsID } });
      message = "News unsaved successfully.";
    }

    res.status(StatusCodes.OK).json({ message });
    return;
  } catch (error) {
    console.log("error in saveNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to save news" });
  }
};

export const getSavedNewsController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 0;

    let allSavedNews = await distinctSavedNewsData({
      query: { user: user._id },
      distinct: "newsId",
    });

    let allNews = await findAllNews({
      query: { _id: { $in: allSavedNews } },
      page,
      limit,
    });

    res.status(StatusCodes.OK).json({
      data: allNews.map((news) => ({ ...news, isSaved: true })),
      message: "Saved news fetch successfully",
    });
    return;
  } catch (error) {
    console.log("error in getSavedNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to get saved news" });
  }
};

export const newsDislikeNewsController = async (
  req: Request,
  res: Response
) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const newsID = req.params.id as any;

    let news = await findDislike({ query: { newsId: newsID, user: user._id } });
    let message = "";
    if (news) {
      await deleteDislike({ query: { newsId: newsID, user: user._id } });
      message = "News remove from dislike successfully.";
    } else {
      await createDislike({ user: user._id, newsId: newsID });
      message = "News dislike successfully.";
    }

    res.status(StatusCodes.OK).json({
      data: news,
      message: "News fetch successfully",
    });

    return;
  } catch (error) {
    console.log("error in getAllNewsController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to delete memory" });
  }
};

export const saveFilterController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const payload = req.body;

    let checkData = await findSavedNewsFilterSetting({
      query: { user: user._id },
    });

    let saveData;
    if (checkData) {
      saveData = await updateSavedNewsFilterSetting({
        query: { user: user._id },
        update: payload,
      });
    } else {
      saveData = await createSavedNewsFilterSetting({
        user: user._id,
        ...payload,
      });
    }
    return res.status(StatusCodes.OK).json({
      data: saveData,
      message: "Save category successfully",
    });
  } catch (error) {
    console.log("error in saveFilterController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ message: "Internal server error" });
  }
};

export const keepReadingController = async (req: Request, res: Response) => {
  try {
    const user = req.authUser;
    if (!user) {
      return res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ error: "unauthorized" });
    }

    const newsID = req.params.newsId;
    console.log("newsID -- ", newsID);
    const news = await findNews({ query: { _id: newsID } });
    console.log("news -- ", news);
    if (!news) {
      res.status(StatusCodes.OK).json({ data: null, message: "No news found" });
      return;
    }

    const getInterest = await findSavedNewsFilterSetting({
      query: { user: user._id },
    });
    console.log("getInterest -- ", getInterest);
    const allNews = await findAllNews({
      query: {
        _id: { $ne: news._id },
        category: getInterest
          ? { $in: getInterest.saved.filter((item) => item != news.category) }
          : { $nin: news.category },
      },
      select: "_id",
      limit: 50,
    });
    console.log("allNews -- ", allNews);

    let shuffle = allNews.sort(() => 0.5 - Math.random()).slice(0, 20);

    let data = await findAllNews({
      query: { _id: { $in: shuffle } },
    });
    console.log("data -- ", data);

    res.status(StatusCodes.OK).json({
      data: data,
      message: "Keep reading news fetch successfully",
    });
    return;
  } catch (error) {
    console.log("error in keepReadingController -- ", error);
    res
      .status(StatusCodes.INTERNAL_SERVER_ERROR)
      .json({ error: "Failed to fetch keep reading news" });
  }
};
