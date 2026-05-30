 Mann-Whitney U Test — Stock Market Analysis Dashboard

A full-stack statistical analysis web application built with Flask (Python) and Next.js, centered around the Mann-Whitney U Test applied to historical stock market data.

 Project Overview
The main objective of this project is to apply statistical methods studied in class by implementing them as a robust API built with Flask (Python). This API serves as an analytical engine for a concrete project focused on stock market data analysis.
The results are then visualized through an interactive interface built with Next.js, providing a comprehensive dashboard that combines:

Descriptive statistics to understand historical trends
The Mann-Whitney U Test for non-parametric comparison of financial data

🔧 Tech Stack
LayerTechnologyBackend APIPython 3, FlaskFrontendNext.js 14, ReactData SourceYahoo Finance APIStatistical MethodMann-Whitney U Test

 API Endpoints
Method EndpointDescriptionGET/api/mann-whitneyRun the Mann-Whitney U Test on two stock datasetsOPTIONS/api/compareCORS preflight / compare two stock series

📈 Features

Live Stock Data — Fetches historical stock prices via Yahoo Finance API
Interactive Charts — Time series visualizations of stock price evolution
Mann-Whitney U Test — Non-parametric statistical comparison between two stock samples
KPI Dashboard — Key performance indicators computed from the statistical analysis
Descriptive Statistics — Summary metrics for raw financial data


📐 Statistical Method: Mann-Whitney U Test
The Mann-Whitney U Test is a non-parametric statistical test used to determine whether two independent samples come from the same distribution. In this project, it is applied to compare the performance of two stocks (or two time periods) without assuming normality of the data.
Why Mann-Whitney U?

Does not require normally distributed data
Robust for financial time series which often show skewness
Useful for comparing two independent groups (e.g., two different stocks or two market periods)
