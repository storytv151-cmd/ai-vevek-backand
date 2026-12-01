import axios from "axios";
require("dotenv").config();

export const getAllNewsController = async (req: any, res: any) => {
  try {
    let response = await axios.get(`${process.env.NEWS_PORT}/news/all`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getOneNewsController = async (req: any, res: any) => {
  try {
    let newsId = req.params.id;
    let response = await axios.get(
      `${process.env.NEWS_PORT}/news/details/${newsId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getHeaderDataOfNewsController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.NEWS_PORT}/news/header-data`,
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getAllSavedNewsController = async (req: any, res: any) => {
  try {
    let response = await axios.get(`${process.env.NEWS_PORT}/news/saved-news`, {
      headers: {
        Authorization: req.headers["authorization"],
      },
      params: req.query || {},
    });

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const getKeepReadingNewsController = async (req: any, res: any) => {
  try {
    let response = await axios.get(
      `${process.env.NEWS_PORT}/news/keep-reading/${req.params.newsId}`,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const saveCategoryNewsController = async (req: any, res: any) => {
  try {
    let response = await axios.post(
      `${process.env.NEWS_PORT}/news/save-category`,
      req.body,
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const doSavedandUnsavedNewsController = async (req: any, res: any) => {
  try {
    let response = await axios.post(
      `${process.env.NEWS_PORT}/news/save-news/${req.params.id}`,
      {},
      {
        headers: {
          Authorization: req.headers["authorization"],
        },
        params: req.query || {},
      }
    );

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};

export const dislikeNewsController = async (req: any, res: any) => {
  try {
    let newsId = req.params.id;
    let response = await axios.patch(
      `${process.env.NEWS_PORT}/news/dislike/${newsId}`,
      {},
      {
        headers: {
          Authorization: req.headers["authorization"],
          "Content-Type": "application/json",
        },
      }
    );

    const news = response.data;

    return res.status(response.status).json(news);
  } catch (error) {
    console.error("Error while fetching news", error);
    res
      .status(error?.status || 500)
      .json({ error: error?.response?.data?.message });
  }
};
