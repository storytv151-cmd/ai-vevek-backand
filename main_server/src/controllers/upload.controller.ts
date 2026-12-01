import axios from "axios";
import FormData from "form-data";
import { StatusCodes } from "http-status-codes";
require("dotenv").config();

export const uploadMediaController = async (req: any, res: any) => {
  try {
    // console.log(req.body.files, "-=-=-=-=-=-=-=-=-");

    const form = new FormData();

    // if file comes from client upload through main service
    form.append("file", req.body.files[0].buffer, {
      filename: req.body.files[0].originalname,
      contentType: req.body.files[0].mimetype,
    });

    const response = await axios.post(`${process.env.USER_PORT}/upload`, form, {
      headers: {
        ...form.getHeaders(),
        Authorization: req.headers.authorization,
      },
    });

    return res.status(StatusCodes.OK).json(response.data);
  } catch (error: any) {
    console.error("Error uploading media:", error?.response?.data || error);
    return res.status(error?.status || 500).json({
      error: error?.response?.data?.message || "Upload failed",
    });
  }
};
