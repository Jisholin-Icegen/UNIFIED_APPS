<%@ Page Language="C#" AutoEventWireup="true" CodeFile="KitchenOrderReport.aspx.cs" Inherits="FoodDashboard_KitchenOrderReport" %>

<html lang="en">

<head>
    <title>Kitchen Order Report | DIAL50</title>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="../favicon.png" />
    <link rel="stylesheet" type="text/css" href="../css/bootstrap.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/sumoselect.min.css">
    <link rel="stylesheet" type="text/css" href="../css/style.css" />
    <link rel="stylesheet" href="../fontawesome/css/all.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/KitchenOrderReport.css" />
    <link href="../css/changepwd.css" rel="stylesheet" />

    <script src="../js/jquery-3.6.4.min.js" type="text/javascript"></script>
    <script src="../js/KitchenOrderReport.js" type="text/javascript"></script>
    <script src="../js/exceljs.min.js"></script>
    <script src="../js/aes.js" type="text/javascript"></script>
    <script src="../js/bulk.js" type="text/javascript"></script>
    <script src="../js/ChangePassword.js" type="text/javascript"></script>
    <telerik:RadCodeBlock ID="RadCodeBlock" runat="server">
        <script type="text/javascript">
            var dataSet = [], hurl = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>' + '://' + '<%=ConfigurationManager.AppSettings["EPEServer"].ToString() %>' + ':' + '<%=ConfigurationManager.AppSettings["AppPort"].ToString() %>' + "/FoodDashboard/",
                urlPageValidation = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>' + '://' + '<%=ConfigurationManager.AppSettings["EPEServer"].ToString() %>' + ':' + '<%=ConfigurationManager.AppSettings["AppPort"].ToString() %>' + "/MasterPage/Service/Service.aspx?",
                CryptoKey = '<%=ConfigurationManager.AppSettings["CryptoKey"].ToString() %>',
                CryptoPwd = '<%=ConfigurationManager.AppSettings["CryptoIV"].ToString() %>',
                ConProtocol = '<%=ConfigurationManager.AppSettings["HTTP"].ToString() %>',
                olddatetime = '', prebook = '', TimerHome, ToUpdate = false,
                FPatientName = '', TPatientName = '', MRDPatientName = '', GCancelReason, GFinishReason, GTagID, CurrentDStatus, GReqID, GPorterID, IsEdit, GMIndex = '0', GExtn = '', ReqDate = '', ReqTime = '', ReqCat = '0', RFromID = '0', RToID = '0', RPreBook = '0',
                Efrom, ETo, ECategory, EDate, EPatient, Remarks, AReqID, APorter1, APorter2, ADept, Isclear = false, PorterID1 = ''; PorterName1 = ''; PorterID = ''; PorterName = '', PORTERGROUP = '', ISMULTIPORTER = 'NO', IsReturn = 'NO',
                    MAReqID = '', MADept = '', MACount = 60, MANReqID = '', MANCount = 60, MANPorterID = '', MANPorterName = '', GPatientName = '', GFrom = '', GStatus = '2', GOMI = '0', GUser = '', ATReqNB = '',
                    IsMRD = 'NO';

            var PorterCurTasks = '', PendingTasks = '', ATPorterID = '', ATPorterName = '', ATStatus = '', ATReqNB = '';

            var EUserID = '', EUserName = '', ERoleID = '', EDefaultLocation = '', Erolename = '', EIsActive = '', ERoleName = '', ENearByZoneArr = '', ENearByZoneIDs = '', EMId = '';

            var grid, gridMasterTable, pageSize = 15, pageIndex = 0;

            $(document).ready(function () {
                InitChangePassword();
                $("#txtPlanDate").val(new Date().toISOString().split('T')[0]);
                LoadDietTypeDropdown();
                LoadServingDropdown();
                LoadOrderReports();

                var userName = sessionStorage.getItem('NAME') || '';
                var userRole = sessionStorage.getItem('ROLENAME') || '';
                var roleId = parseInt(sessionStorage.getItem("ROLE")) || 0;
                if (roleId === 14) {
                    $("#foodOrderContainer").show();
                } else {
                    $("#foodOrderContainer").next("br").remove();
                    $("#foodOrderContainer").remove();
                }
                $('#spndepNursname').text(userName);
                $('#spnUserTypeLabel').text(userRole);
                $('#spanUserName').text(userName);
                $('#hfUserName').val(userName);
                $('#hfUserRole').val(userRole);

                LoadNotifications();
                $('#notificationBell').off('click').on('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    $('#notificationDropdown').toggleClass('show');
                    if ($('#notificationDropdown').hasClass('show')) {
                        LoadNotifications();
                    }
                });
                $(document).on('click', function (e) {
                    if (!$(e.target).closest('.notification-wrapper').length) {
                        $('#notificationDropdown').removeClass('show');
                    }
                });
                $('#markAllRead').off('click').on('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    MarkAllNotificationsAsRead();
                });

                $("#txtPlanDate, #ddlDietType, #ddlServing, #ddlCutoffTime, #ddlMenuChoices, #ddlMenuAddOns, #ddlHideDietBreakdown, #ddlKitchen, #chkExcludeDischarged").on("change", function () {
                    LoadOrderReports();
                });

                $("#btnRefreshReport, #btnSelectMenu").on("click", function () {
                    LoadOrderReports();
                });

                $("#btnPrintPDF").on("click", function () {
                    window.print();
                });
            });
        </script>
    </telerik:RadCodeBlock>
</head>
<body>
    <form id="formCategory" runat="server">
        <telerik:RadScriptManager ID="RadScriptManager" runat="server">
        </telerik:RadScriptManager>
        <asp:HiddenField ID="HFCancelReqID" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="HFERID" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="HFERNO" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="HFStatusID" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="HFDWExportHeader" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="HFDWSearchQuery" runat="server" ClientIDMode="Static" />

        <style>
            @keyframes tutorialBlink {
                0%, 100% {
                    opacity: 1;
                    transform: scale(1);
                }

                50% {
                    opacity: .35;
                    transform: scale(1.25);
                }
            }
        </style>

        <div id="tutorialPopup"
            style="position: fixed; inset: 0; background: rgba(0,0,0,.55); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); display: none; justify-content: center; align-items: center; z-index: 100001;">
            <div style="width: 910px; max-width: 95%; background: #fff; border-radius: 20px; overflow: hidden; box-shadow: 0 30px 70px rgba(0,0,0,.35);">
                <div style="height: 78px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #ECECEC; background: #fff;">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <div style="width: 38px; height: 38px; border-radius: 50%; background: #DDF8EF; color: #00A86B; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex: 0 0 auto;">?</div>
                        <div>
                            <h3 style="margin: 0; font-size: 20px; color: #16213E; font-weight: 700; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">Video Tutorial</h3>
                            <p style="margin: 2px 0 0; font-size: 14px; color: #8A94A6; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;">A quick walkthrough of the admin console</p>
                        </div>
                    </div>
                    <button type="button" id="closeTutorial"
                        style="width: 42px; height: 42px; min-width: 42px; min-height: 42px; border: none; border-radius: 50%; background: #EEF3F8; color: #6B7280; font-size: 20px; font-weight: 700; cursor: pointer; flex: 0 0 auto; display: flex; align-items: center; justify-content: center; padding: 0; line-height: 1; font-family: Arial, sans-serif;">
                        &#10005;</button>
                </div>

                <div style="background: #1B1B1B; min-height: 420px; display: flex; align-items: center; justify-content: center;">
                    <video id="tutorialVideo" controls preload="metadata"
                        style="width: 100%; display: block; background: #000; min-height: 420px; max-height: 520px;">
                        <source src="/videos/AdminTutorial.mp4" type="video/mp4">
                        Your browser does not support the video tag.
                    </video>
                </div>
            </div>
        </div>

        <script>
            (function () {
                function initTutorialPopup() {
                    var popup = document.getElementById("tutorialPopup");
                    var video = document.getElementById("tutorialVideo");
                    var watch = document.getElementById("watchTutorial");
                    var close = document.getElementById("closeTutorial");

                    if (!popup || !watch || !close) return;

                    watch.addEventListener("click", function () {
                        popup.style.display = "flex";
                        if (video) {
                            video.currentTime = 0;
                            setTimeout(function () {
                                video.play().catch(function (e) {
                                    console.log("Autoplay blocked or video not ready:", e);
                                });
                            }, 50);
                        }
                    });

                    function closeTutorial() {
                        popup.style.display = "none";
                        if (video) {
                            video.pause();
                            video.currentTime = 0;
                        }
                    }

                    close.addEventListener("click", closeTutorial);

                    popup.addEventListener("click", function (e) {
                        if (e.target === popup) closeTutorial();
                    });

                    document.addEventListener("keydown", function (e) {
                        if (e.key === "Escape" && popup.style.display === "flex") {
                            closeTutorial();
                        }
                    });
                }

                if (document.readyState === "loading") {
                    document.addEventListener("DOMContentLoaded", initTutorialPopup);
                } else {
                    initTutorialPopup();
                }
            })();
        </script>

        <div id="loader" class="loader-wrapper">
            <img src="../images/Traczo.svg" alt="Traczo">
        </div>

        <div class="main-wrapper">
            <div class="main-screen-wrap">
                <div class="main-screen-inner">
                    <div class="screen-left-panel">
                        <div class="screen-left-sticky">
                            <div>
                                <div class="traczo-logo">
                                    <a href="../Index/Index.aspx">
                                        <img src="../images/Traczo.svg" alt="Traczo">
                                    </a>
                                </div>
                                <div class="hospital-img">
                                    <img src="../images/hospitaleq.jpg" alt="Hospital">
                                </div>
                                <div class="hospital-title">
                                    <h5>Welcome</h5>
                                    <h6>Burjeel Medical City (BMC)</h6>
                                    <p>Mohamed Bin Zayed City - Abu Dhabi - United Arab Emirates</p>
                                </div>
                                <div class="left-panel-menu">
                                    <ul>
                                        <li>
                                            <a href="../Index/Index.aspx">
                                                <span>
                                                    <img src="../images/home.png" alt="Home"></span> Home
                                            </a>
                                        </li>
                                        <li style="display: none">
                                            <a href="dashboard.html">
                                                <span>
                                                    <img src="../images/dashboard.png" alt="Dashboard"></span> Dashboard
                                            </a>
                                        </li>
                                        <li>
                                            <a href="#" onclick="redirectFloorwiseTrac()">
                                                <span>
                                                    <img src="../images/world-map.png" alt="Map"></span> Map
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Track/TrackNew.aspx">
                                                <span>
                                                    <img src="../images/doc.png" alt="Track"></span> Track
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Reports/Report.aspx">
                                                <span>
                                                    <img src="../images/clipboard.png" alt="Reports"></span> Reports
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Planner/Planner.aspx">
                                                <span>
                                                    <img src="../images/spiral-calendar.png" alt="Planner"></span> Planner
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Category.aspx">
                                                <span>
                                                    <img src="../images/category-master.png" alt="Task Types"></span> Task Types
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Porter.aspx">
                                                <span>
                                                    <img src="../images/porter-master.png" alt="Porter Master"></span> Porter Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Users.aspx">
                                                <span>
                                                    <img src="../images/porter-master.png" alt="Location Master"></span> User Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Equipment.aspx">
                                                <span>
                                                    <img src="../images/Equipment.png" alt="Location Master"></span> Equipment Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Locations.aspx">
                                                <span>
                                                    <img src="../images/location.png" alt="Location Master"></span> Location Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Department.aspx">
                                                <span>
                                                    <img src="../images/location.png" alt="Location Master"></span> Department Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/PerformLogs.aspx">
                                                <span>
                                                    <img src="../images/priority.png" alt="Location Master"></span> P3rform Logs
                                            </a>
                                        </li>
                                        <li>
                                            <a onclick="javascript:Bulk();" href="#">
                                                <span>
                                                    <img src="../images/upload-task.png" alt="Upload Tasks"></span> Upload Tasks
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Group.aspx">
                                                <span>
                                                    <img src="../images/group-master.png" alt="Group Master"></span> Group Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Remarks.aspx">
                                                <span>
                                                    <img src="../images/memo.png" alt="Group Master"></span> Remarks Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../FoodDashboard/PatientDietAssignment.aspx">
                                                <span>
                                                    <img src="../images/PATIENTS.png" alt="PatientDiet Assignment"></span> Patient
                                            </a>
                                        </li>
                                        <li class="current-menu-item">
                                            <a href="../FoodDashboard/DietTypeManagement.aspx">
                                                <span>
                                                    <img src="../images/DIETS.png" alt="Diet Types"></span> Diet Types
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../FoodDashboard/MenuMaster.aspx">
                                                <span>
                                                    <img src="../images/MENUS.png" alt="Menu Master"></span> MenuMaster
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../FoodDashboard/Kitchen.aspx">
                                                <span>
                                                    <img src="../images/KITCHENS.png" alt="Kitchen"></span> Kitchen
                                            </a>
                                        </li>
                                    </ul>
                                </div>
                            </div>
                            <br />
                            <br />
                            <br />
                            <div>
                                <div class="profile-link" onmouseover="HoverOpenSideBar()" onmouseout="OutOpenSideBar()">
                                    <div class="profile-img">
                                    </div>
                                    <div class="profile-designation">
                                        <h6><span id="spanUserName"></span>
                                            <br />
                                            <br />
                                            <span style="text-decoration: underline; font-size: 12px;">Log out</span></h6>
                                    </div>
                                    <a href="../login.aspx" class="stretched-link"></a>
                                    <img src="../images/User.png" class="ImgUser" onmouseover="HoverOpenSideBar()" alt="Profile" />
                                    <div class="DivPassword" id="DivPassword" style="display: none" align="left">
                                        <ul class='Pmenu'>
                                            <li><a onclick="ChangePassword();">Change Password </a></li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="screen-right-panel">
                        <div style="position: absolute; top: 12px; right: 30px; z-index: 1000;">
                            <div style="background: white; padding: 6px 16px 6px 18px; border-radius: 40px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); border: 1px solid rgba(255,255,255,0.2); display: flex; align-items: center; gap: 12px;">
                                <div style="display: flex; flex-direction: column; align-items: flex-end;">
                                    <span style="font-weight: 700; color: #0f172a; font-size: 14px;" id="spndepNursname"></span>
                                    <span style="font-weight: 500; color: #6b7280; font-size: 11px;" id="spnUserTypeLabel"></span>
                                </div>
                                <div style="width: 1px; height: 30px; background: #e5e7eb;"></div>
                                <div class="notification-bell" id="notificationBell">
                                    <img src="../images/bell-icon.png" alt="Notifications" class="bell-icon" />
                                    <span class="notification-badge" id="notificationCount">0</span>
                                </div>
                                <a href="../login.aspx" title="Logout" style="display: flex; align-items: center; gap: 6px; padding: 4px 12px 4px 8px; border-radius: 20px; transition: all 0.2s; text-decoration: none; color: #dc2626; cursor: pointer; font-size: 13px; font-weight: 500;"
                                    onmouseover="this.style.background='#fee2e2'; this.style.color='#b91c1c';"
                                    onmouseout="this.style.background='transparent'; this.style.color='#dc2626';">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                                        <polyline points="16 17 21 12 16 7"></polyline>
                                        <line x1="21" y1="12" x2="9" y2="12"></line>
                                    </svg>
                                    Logout
                                </a>
                            </div>
                        </div>

                        <div class="notification-wrapper">
                            <div class="notification-dropdown" id="notificationDropdown">
                                <div class="notification-header">
                                    <h6>Notifications</h6>
                                    <button class="mark-all-read" id="markAllRead">
                                        <img src="../images/check-double-icon.png" alt="Mark all as read" class="check-icon" />
                                        Mark all as read
                                    </button>
                                </div>
                                <div class="notification-list" id="notificationList">
                                    <div style="text-align: center; padding: 20px; color: #888;">Loading...</div>
                                </div>
                            </div>
                        </div>

                        <div class="report-header">
                            <div>
                                <h1 style="margin: 0; display: inline-flex; align-items: center; gap: 16px; flex-wrap: wrap;">
                                    <span>Kitchen Summary Report</span>
                                    <button type="button" id="watchTutorial"
                                        title="Kitchen Summary Report Info"
                                        onmouseover="this.style.background='rgba(100,116,139,.18)';"
                                        onmouseout="this.style.background='rgba(100,116,139,.10)';"
                                        style="background: rgba(100,116,139,.10); border: 1px solid rgba(100,116,139,.18); border-radius: 20px; height: 30px; padding: 0 11px 0 8px; display: inline-flex; align-items: center; gap: 6px; color: #64748b; font-size: 12px; font-weight: 600; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; cursor: pointer; transition: .2s;">
                                        <svg viewBox="0 0 24 24" fill="none" style="width: 16px; height: 16px; flex-shrink: 0;">
                                            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" />
                                            <path d="M12 10.5V16" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
                                            <circle cx="12" cy="7.5" r="1.4" fill="currentColor" />
                                        </svg>
                                        <span>Info</span>
                                    </button>
                                </h1>
                                <p style="margin: 4px 0 0 0;">This report is for the kitchen to prepare meals based on the information provided in this report.</p>
                            </div>
                        </div>

                        <div class="ksr-filter-section">
                            <div class="ksr-form-row">
                                <label class="ksr-label" for="txtPlanDate">Meal Order Date</label>
                                <div class="ksr-control-inline">
                                    <input type="date" id="txtPlanDate" class="ksr-input" />
                                    <label class="ksr-checkbox-label">
                                        <input type="checkbox" id="chkExcludeDischarged" />
                                        <span>Do not include discharged patients</span>
                                    </label>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label" for="ddlServing">Serve Session</label>
                                <div class="ksr-control">
                                    <select id="ddlServing">
                                        <option value="">[Select Session]</option>
                                    </select>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label" for="ddlCutoffTime">Cutoff Time Option</label>
                                <div class="ksr-control">
                                    <select id="ddlCutoffTime">
                                        <option value="">[All Timeframes]</option>
                                    </select>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label" for="ddlMenuChoices">Include Menu Choices</label>
                                <div class="ksr-control">
                                    <select id="ddlMenuChoices">
                                        <option value="GROUP">Group in Menu Name</option>
                                        <option value="SEPARATE">Separate Row</option>
                                    </select>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label" for="ddlMenuAddOns">Include Menu Add-Ons</label>
                                <div class="ksr-control-inline">
                                    <select id="ddlMenuAddOns">
                                        <option value="SEPARATE">In separate section</option>
                                        <option value="INLINE">Include with meal</option>
                                        <option value="NONE">Do not include</option>
                                    </select>
                                    <span class="ksr-hint">(Include Beverage, Soup, Dessert, Vegetable, Salad, Accompaniment)</span>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label" for="ddlHideDietBreakdown">Hide Diet Type Breakdown</label>
                                <div class="ksr-control ksr-control-sm">
                                    <select id="ddlHideDietBreakdown">
                                        <option value="NO">No</option>
                                        <option value="YES">Yes</option>
                                    </select>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label" for="ddlDietType">Select Diet / Menu</label>
                                <div class="ksr-control-split">
                                    <div class="ksr-control-inline">
                                        <select id="ddlDietType">
                                            <option value="">All Menu</option>
                                        </select>
                                        <button type="button" id="btnSelectMenu" class="ksr-btn-light">Select</button>
                                    </div>
                                    <div class="ksr-control-inline">
                                        <label class="ksr-inline-label" for="ddlKitchen">OR select Kitchen</label>
                                        <select id="ddlKitchen">
                                            <option value="">[Select Kitchen]</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div class="ksr-form-row">
                                <label class="ksr-label">Selected Menu</label>
                                <div class="ksr-selected-text" id="lblSelectedMenu">All Menu</div>
                            </div>

                            <div class="ksr-action-bar">
                                <div class="ksr-action-left">
                                    <button type="button" id="btnRefreshReport" class="ksr-btn-light">Refresh</button>
                                    <button type="button" id="btnPrintPDF" class="ksr-btn-teal">Print / PDF</button>
                                    <button type="button" id="btnExportCSV" class="ksr-btn-teal">Export Excel</button>
                                </div>
                                <div class="ksr-action-right">
                                    <button type="button" id="btnPatientMealInfo" class="ksr-btn-teal">Patient Meal &amp; Diet Information</button>
                                </div>
                            </div>
                        </div>

                        <div class="ksr-preview-label">Report Preview :</div>

                        <div class="ksr-report-sheet" id="printableKitchenSheet">
                            <div class="ksr-sheet-header">
                                <div>
                                    <h2 class="ksr-sheet-title">KITCHEN SUMMARY REPORT</h2>
                                    <table class="ksr-meta-table">
                                        <tr>
                                            <td>Meal Order Date</td>
                                            <td>: <span id="lblMetaOrderDate"></span></td>
                                        </tr>
                                        <tr>
                                            <td>Serve Session</td>
                                            <td>: <span id="lblMetaServeSession">All Sessions [All Timeframes]</span></td>
                                        </tr>
                                        <tr>
                                            <td>Selected Menu</td>
                                            <td>: <span id="lblMetaSelectedMenu">All Menu</span></td>
                                        </tr>
                                    </table>
                                </div>
                                <div class="ksr-sheet-logo">
                                    <img src="../images/Traczo.svg" alt="Hospital Logo" />
                                    <span>BURJEEL MEDICAL CITY</span>
                                </div>
                            </div>

                            <table class="ksr-report-table">
                                <thead>
                                    <tr>
                                        <th style="width: 19%;">Menu Name</th>
                                        <th style="width: 13%;">Diet Type</th>
                                        <th style="width: 17%;">Patient / MRN</th>
                                        <th style="width: 10%;">Room / Bed</th>
                                        <th style="width: 8%;">Time</th>
                                        <th style="width: 11%;">Allergy</th>
                                        <th style="width: 12%;">Remarks</th>
                                        <th style="width: 7%; text-align: center;">Total Order</th>
                                    </tr>
                                </thead>
                                <tbody id="tblKitchenSummaryBody"></tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <script src="../js/bootstrap.bundle.min.js"></script>
        <script src="../js/jquery.sumoselect.min.js"></script>
        <script src="../js/style.js"></script>

        <div class="meal-order-modal-overlay" id="patientMealInfoModal">
            <div class="meal-order-modal">
                <div class="meal-modal-banner">
                    <div class="meal-modal-banner-title-wrap">
                        <span class="meal-modal-banner-title">Patient Meal &amp; Diet Information</span>
                        <span class="meal-modal-mode-badge badge-patient" id="lblPatientInfoModalDate"></span>
                    </div>
                    <button type="button" class="meal-modal-close-btn" id="closePatientMealInfoModal">&times;</button>
                </div>
                <div class="meal-modal-scroll-body">
                    <div style="overflow-x: auto;">
                        <table class="ksr-report-table">
                            <thead>
                                <tr>
                                    <th>Room / Bed</th>
                                    <th>Patient Name</th>
                                    <th>MRN</th>
                                    <th>Diet Type</th>
                                    <th>Allergy</th>
                                    <th>Session</th>
                                    <th>Menu Item</th>
                                    <th>Qty</th>
                                    <th>Remarks</th>
                                </tr>
                            </thead>
                            <tbody id="tblPatientMealInfoBody"></tbody>
                        </table>
                    </div>
                    <div class="meal-modal-bottom-close">
                        <button type="button" class="btn-modal-close-secondary" id="btnClosePatientMealInfoBottom">Close</button>
                    </div>
                </div>
            </div>
        </div>
    </form>
</body>
</html>