<%@ Page Language="C#" AutoEventWireup="true" CodeFile="PatientDietAssignment.aspx.cs" Inherits="FoodDashboard_PatientDietAssignment" %>

<html lang="en">

<head>
    <title>Patient | DIAL50</title>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="../favicon.png" />
    <link rel="stylesheet" type="text/css" href="../css/bootstrap.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/sumoselect.min.css" />
    <link rel="stylesheet" href="../fontawesome/css/all.min.css" />
    <link rel="stylesheet" type="text/css" href="../css/style.css" />
    <link rel="stylesheet" type="text/css" href="../css/PatientDietAssignment.css" />
    <link href="../css/changepwd.css" rel="stylesheet" />
    <script src="../js/jquery-3.6.4.min.js" type="text/javascript"></script>
    <script src="../js/xlsx.full.min.js" type="text/javascript"></script>
    <script src="../js/exceljs.min.js"></script>
    <script src="../js/PatientDietAssignment.js" type="text/javascript"></script>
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
                LoadDietTypeDropdown();
                LoadWardDropdown();
                if (typeof LoadAllergyFilterDropdown === "function") {
                    LoadAllergyFilterDropdown();
                }

                $('#ddlWardFilter').SumoSelect({ placeholder: '--select--' });
                $('#ddlDietFilter').SumoSelect({ placeholder: '--select--' });
                $('#ddlAllergyFilter').SumoSelect({ placeholder: '--select--' });
                $('#ddlDischargeFilter').SumoSelect({ placeholder: '--select--' });
                $('#ddlWard').SumoSelect({ placeholder: '--select--' });
                $('#ddlGender').SumoSelect({ placeholder: '--select--' });
                $('#ddlDietType').SumoSelect({ placeholder: '--select--' });
                $('#ddlNewDietType').SumoSelect({ placeholder: '--select--' });
                $('#ddlCountry').SumoSelect({ placeholder: '--select--' });

                LoadPatientDietAssignments();

                $("#txtSearchPatient").on("keyup", function () {
                    LoadPatientDietAssignments();
                });

                $("#txtAdmissionDateFilter").on("change", function () {
                    LoadPatientDietAssignments();
                });

                $("#ddlWardFilter").on("change", function () {
                    LoadPatientDietAssignments();
                });

                $("#ddlDietFilter").on("change", function () {
                    LoadPatientDietAssignments();
                });

                $("#ddlAllergyFilter").on("change", function () {
                    LoadPatientDietAssignments();
                });

                $("#ddlDischargeFilter").on("change", function () {
                    LoadPatientDietAssignments();
                });

                $("#urgentDietWrap").hide();

                $("#ddlDietType").change(function () {
                    if ($(this).val() !== "") {
                        $("#urgentDietWrap").css("display", "flex");
                    } else {
                        $("#urgentDietWrap").hide();
                        $("#chkUrgentDiet").prop("checked", false);
                    }
                });

                $('#chkIsolation').on('change', function () {
                    if ($(this).is(':checked')) {
                        $('#isolationReasonWrap').show();
                    } else {
                        $('#isolationReasonWrap').hide();
                        $('#txtIsolationReason').val('');
                    }
                });

                $('#chkIsActive').on('change', function () {
                    if ($(this).is(':checked')) {
                        $('#lblIsActiveStatus').text('Active').css('color', '#00a86b');
                    } else {
                        $('#lblIsActiveStatus').text('Inactive').css('color', '#dc2626');
                    }
                });

                var userName = sessionStorage.getItem('NAME') || '';
                var userRole = sessionStorage.getItem('ROLENAME') || '';
                var roleId = parseInt(sessionStorage.getItem("ROLE"), 10) || 0;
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
        <asp:HiddenField ID="hfUserId" runat="server" ClientIDMode="Static" />
        <asp:HiddenField ID="HFDWSearchQuery" runat="server" ClientIDMode="Static" />
        <input type="hidden" id="hdnPatientAction" value="INSERT" />

        <div id="tutorialPopup" class="tutorial-overlay">
            <div class="tutorial-dialog">
                <div class="tutorial-dialog-header">
                    <div class="tutorial-title-group">
                        <div class="tutorial-q-badge">?</div>
                        <div>
                            <h3>Video Tutorial</h3>
                            <p>A quick walkthrough of the admin console</p>
                        </div>
                    </div>
                    <button type="button" id="closeTutorial" class="tutorial-close-btn">&#10005;</button>
                </div>
                <div class="tutorial-video-stage">
                    <video id="tutorialVideo" controls preload="metadata">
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
                                video.play().catch(function () { });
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
                                <div class="food-order-btn-container" id="foodOrderContainer">
                                    <button type="button" class="food-order-btn" onclick="openFoodOrder()">
                                        <img src="../images/food-order.png" alt="Food Order">
                                        Food Order
                                    </button>
                                </div>
                                <div class="left-panel-menu">
                                    <ul>
                                        <li>
                                            <a href="../Index/Index.aspx">
                                                <span><img src="../images/home.png" alt="Home"></span> Home
                                            </a>
                                        </li>
                                        <li style="display: none">
                                            <a href="dashboard.html">
                                                <span><img src="../images/dashboard.png" alt="Dashboard"></span> Dashboard
                                            </a>
                                        </li>
                                        <li>
                                            <a href="#" onclick="redirectFloorwiseTrac()">
                                                <span><img src="../images/world-map.png" alt="Map"></span> Map
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Track/TrackNew.aspx">
                                                <span><img src="../images/doc.png" alt="Track"></span> Track
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Reports/Report.aspx">
                                                <span><img src="../images/clipboard.png" alt="Reports"></span> Reports
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Planner/Planner.aspx">
                                                <span><img src="../images/spiral-calendar.png" alt="Planner"></span> Planner
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Category.aspx">
                                                <span><img src="../images/category-master.png" alt="Task Types"></span> Task Types
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Porter.aspx">
                                                <span><img src="../images/porter-master.png" alt="Porter Master"></span> Porter Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Users.aspx">
                                                <span><img src="../images/porter-master.png" alt="User Master"></span> User Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Equipment.aspx">
                                                <span><img src="../images/Equipment.png" alt="Equipment Master"></span> Equipment Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Locations.aspx">
                                                <span><img src="../images/location.png" alt="Location Master"></span> Location Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Department.aspx">
                                                <span><img src="../images/location.png" alt="Department Master"></span> Department Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/PerformLogs.aspx">
                                                <span><img src="../images/priority.png" alt="Perform Logs"></span> P3rform Logs
                                            </a>
                                        </li>
                                        <li>
                                            <a onclick="javascript:Bulk();" href="#">
                                                <span><img src="../images/upload-task.png" alt="Upload Tasks"></span> Upload Tasks
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Group.aspx">
                                                <span><img src="../images/group-master.png" alt="Group Master"></span> Group Master
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../Master/Remarks.aspx">
                                                <span><img src="../images/memo.png" alt="Remarks Master"></span> Remarks Master
                                            </a>
                                        </li>
                                        <li class="current-menu-item">
                                            <a href="../FoodDashboard/PatientDietAssignment.aspx">
                                                <span><img src="../images/PATIENTS.png" alt="Patient"></span> Patient
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../FoodDashboard/DietTypeManagement.aspx">
                                                <span><img src="../images/DIETS.png" alt="Diet Types"></span> Diet Types
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../FoodDashboard/MenuMaster.aspx">
                                                <span><img src="../images/MENUS.png" alt="Menu Master"></span> MenuMaster
                                            </a>
                                        </li>
                                        <li>
                                            <a href="../FoodDashboard/Kitchen.aspx">
                                                <span><img src="../images/KITCHENS.png" alt="Kitchen"></span> Kitchen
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
                                    <div class="profile-img"></div>
                                    <div class="profile-designation">
                                        <h6><span id="spanUserName"></span>
                                            <br />
                                            <br />
                                            <span style="text-decoration: underline; font-size: 12px;">Log out</span>
                                        </h6>
                                    </div>
                                    <a href="../login.aspx" class="stretched-link"></a>
                                    <img src="../images/User.png" class="ImgUser" onmouseover="HoverOpenSideBar()" alt="Profile" />
                                    <div class="DivPassword" id="DivPassword" style="display: none" align="left">
                                        <ul class='Pmenu'>
                                            <li><a onclick="ChangePassword();">Change Password</a></li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="screen-right-panel patient-diet-page">
                        <div class="user-pill-bar">
                            <div class="user-pill-card">
                                <div class="user-pill-meta">
                                    <span class="user-pill-name" id="spndepNursname"></span>
                                    <span class="user-pill-role" id="spnUserTypeLabel"></span>
                                </div>
                                <div class="user-pill-divider"></div>
                                <div class="notification-bell" id="notificationBell">
                                    <img src="../images/bell-icon.png" alt="Notifications" class="bell-icon" />
                                    <span class="notification-badge" id="notificationCount">0</span>
                                </div>
                                <a href="../login.aspx" title="Logout" class="user-pill-logout">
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
                                    <button type="button" class="mark-all-read" id="markAllRead">
                                        <img src="../images/check-double-icon.png" alt="Mark all as read" class="check-icon" />
                                        Mark all as read
                                    </button>
                                </div>
                                <div class="notification-list" id="notificationList">
                                    <div class="notification-loading">Loading...</div>
                                </div>
                            </div>
                        </div>

                        <div class="diet-header">
                            <div class="diet-header-left">
                                <h1>
                                    <span>Patient Diet Assignment</span>
                                    <button type="button" id="watchTutorial" class="btn-info-pill" title="Diet Type Management Info">
                                        <svg viewBox="0 0 24 24" fill="none">
                                            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" />
                                            <path d="M12 10.5V16" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
                                            <circle cx="12" cy="7.5" r="1.4" fill="currentColor" />
                                        </svg>
                                        <span>Info</span>
                                    </button>
                                </h1>
                                <p>
                                    View admitted patients and assign or update their active diet plan.
                                    <span id="patientCountText">0 of 0 patients</span>
                                </p>
                            </div>

                            <div class="diet-header-right">
                                <div class="excel-dropdown-wrapper">
                                    <button type="button" class="btn-import-excel" onclick="toggleExcelDropdown(event)">
                                        <svg viewBox="0 0 24 24" fill="none" class="btn-svg-icon">
                                            <path d="M12 3V15M12 15L7 10M12 15L17 10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                                            <path d="M4 17V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V17" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                                        </svg>
                                        Import Excel
                                        <i class="fa fa-chevron-down"></i>
                                    </button>

                                    <input type="file" id="fileExcelImport" accept=".xlsx,.xls,.csv" style="display: none" onchange="handleExcelImport(event)" />

                                    <div class="excel-dropdown-menu" id="excelDropdownMenu">
                                        <a class="excel-dropdown-item" onclick="downloadImportTemplate()">
                                            <i class="fa fa-download"></i>
                                            Download Template
                                        </a>
                                        <a class="excel-dropdown-item" onclick="triggerExcelImport()">
                                            <i class="fa fa-upload"></i>
                                            Import Excel File
                                        </a>
                                    </div>
                                </div>

                                <button type="button" class="btn-admit" onclick="openAdmitPatientModal();">
                                    <span class="patient-plus-icon">
                                        <span class="icon-head"></span>
                                        <span class="icon-body"></span>
                                        <span class="icon-plus">+</span>
                                    </span>
                                    Admit New Patient
                                </button>
                            </div>
                        </div>

                        <div class="diet-filter-bar">
                            <div class="filter-group filter-group-search">
                                <label for="txtSearchPatient" class="filter-label">Search Patient</label>
                                <div class="filter-search">
                                    <span class="search-icon"></span>
                                    <input type="text" id="txtSearchPatient" placeholder="Name, MRN, passport or room..." />
                                </div>
                            </div>
                            <div class="filter-group">
                                <label for="txtAdmissionDateFilter" class="filter-label">Admission Date</label>
                                <div class="filter-field filter-date-box">
                                    <input type="date" id="txtAdmissionDateFilter" title="Admission Date" />
                                </div>
                            </div>
                            <div class="filter-group">
                                <label for="ddlWardFilter" class="filter-label">Ward</label>
                                <div class="filter-select">
                                    <select id="ddlWardFilter">
                                        <option value="">--select--</option>
                                    </select>
                                </div>
                            </div>
                            <div class="filter-group">
                                <label for="ddlDietFilter" class="filter-label">Diet Type</label>
                                <div class="filter-select">
                                    <select id="ddlDietFilter">
                                        <option value="">--select--</option>
                                    </select>
                                </div>
                            </div>
                            <div class="filter-group">
                                <label for="ddlAllergyFilter" class="filter-label">Allergies</label>
                                <div class="filter-select">
                                    <select id="ddlAllergyFilter">
                                        <option value="">--select--</option>
                                    </select>
                                </div>
                            </div>
                            <div class="filter-group">
                                <label for="ddlDischargeFilter" class="filter-label">Discharge Status</label>
                                <div class="filter-select">
                                    <select id="ddlDischargeFilter">
                                        <option value="ALL">All Records</option>
                                        <option value="NON_DISCHARGED">Non-Discharged</option>
                                        <option value="DISCHARGED">Discharged</option>
                                    </select>
                                </div>
                            </div>
                            <div class="filter-group">
                                <label class="filter-label filter-label-spacer">Reset</label>
                                <button type="button" id="btnResetFilters" class="btn-reset-filters" onclick="ResetAllFilters();">
                                    <i class="fa fa-rotate-left"></i>
                                    Reset
                                </button>
                            </div>
                        </div>

                        <div class="diet-table-wrapper">
                            <table class="diet-table">
                                <thead>
                                    <tr>
                                        <th>MRN</th>
                                        <th>Passport No</th>
                                        <th>DOB</th>
                                        <th>Age</th>
                                        <th>Room</th>
                                        <th>Patient</th>
                                        <th>Ward</th>
                                        <th>Country</th>
                                        <th>Isolation</th>
                                        <th>Doctor</th>
                                        <th>Current Diet</th>
                                        <th>Allergies</th>
                                        <th>Notes</th>
                                        <th>Admission Date</th>
                                        <th>Discharged</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody id="tblPatientDietBody">
                                </tbody>
                            </table>
                            <div id="emptyDietMessage" class="empty-diet-message">
                                No patient diet assignments found.
                            </div>
                        </div>
                        <div class="loaderElement" style="display: none">
                            <div class="loader-spinner"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="modal fade" id="modalSuccess" tabindex="-1" aria-labelledby="reportsModalLabel" aria-hidden="true">
            <div class="modal-dialog modal-dialog-centered modal-md">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Success</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">
                            <img src="../images/close-white.svg" alt="Close">
                        </button>
                    </div>
                    <div class="modal-body">
                        <div class="row">
                            <div class="col-md-12">
                                <div class="mb-3 text-center">
                                    <img src="../images/icon-success.gif" alt="Icon Success">
                                    <div class="mb-3 text-center">
                                        <span id="LBLRequestResult"></span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="modal fade" id="admitPatientModal" tabindex="-1" data-bs-backdrop="static" data-bs-keyboard="false">
            <div class="modal-dialog modal-dialog-centered modal-xl">
                <div class="modal-content custom-admit-modal">
                    <div class="modal-header custom-modal-header">
                        <div class="modal-title-wrap">
                            <span class="patient-header-icon">
                                <span class="patient-head"></span>
                                <span class="patient-body"></span>
                                <span class="patient-plus">+</span>
                            </span>
                            <h2>Admit New Patient</h2>
                        </div>
                        <button type="button" class="custom-close-btn" data-bs-dismiss="modal">×</button>
                    </div>
                    <div class="modal-body custom-modal-body">
                        <div class="admit-grid">
                            <div class="admit-field">
                                <label for="txtPatientName">FULL NAME <span>*</span></label>
                                <input type="text" id="txtPatientName" class="admit-input" placeholder="Enter full name" />
                            </div>
                            <div class="admit-field">
                                <label for="ddlCountry">COUNTRY <span>*</span></label>
                                <select id="ddlCountry" class="admit-select">
                                    <option value="">--select--</option>
                                </select>
                            </div>

                            <div class="admit-field">
                                <label for="txtMRN">MRN NUMBER <span>*</span></label>
                                <input type="text" id="txtMRN" class="admit-input" placeholder="e.g. MRN10245" />
                            </div>
                            <div class="admit-field">
                                <label for="txtPassportNo">PASSPORT NO</label>
                                <input type="text" id="txtPassportNo" class="admit-input" placeholder="e.g. N8067344" />
                            </div>

                            <div class="admit-field">
                                <label for="txtDOB">DATE OF BIRTH</label>
                                <input type="date" id="txtDOB" class="admit-input" onchange="calculateAgeFromDOB()" />
                            </div>
                            <div class="admit-field">
                                <label for="txtAge">AGE</label>
                                <input type="text" id="txtAge" placeholder="e.g. 62" />
                            </div>

                            <div class="admit-field">
                                <label for="txtDoctor">DOCTOR <span>*</span></label>
                                <input type="text" id="txtDoctor" placeholder="e.g. Dr. Mehta" />
                            </div>
                            <div class="admit-field">
                                <label for="ddlWard">WARD <span>*</span></label>
                                <select id="ddlWard">
                                    <option value="">--select--</option>
                                </select>
                            </div>

                            <div class="admit-field">
                                <label for="txtRoom">ROOM <span>*</span></label>
                                <input type="text" id="txtRoom" placeholder="e.g. 402" />
                            </div>
                            <div class="admit-field">
                                <label for="txtBed">BED</label>
                                <input type="text" id="txtBed" placeholder="A" />
                            </div>

                            <div class="admit-field">
                                <label for="ddlGender">GENDER</label>
                                <select id="ddlGender">
                                    <option value="">--select--</option>
                                    <option value="Male">Male</option>
                                    <option value="Female">Female</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                            <div class="admit-field">
                                <label for="chkIsActive">ISACTIVE</label>
                                <div class="status-switch-box">
                                    <label class="switch">
                                        <input type="checkbox" id="chkIsActive" checked />
                                        <span class="slider"></span>
                                    </label>
                                    <span id="lblIsActiveStatus" class="status-switch-label">Active</span>
                                </div>
                            </div>

                            <div class="admit-field full-width">
                                <label>KNOWN ALLERGIES</label>
                                <div class="allergy-wrap" id="allergyPillsContainer">
                                    <span class="allergy-pill" id="pillOthers" data-value="Others">Others</span>
                                    <div id="customAllergyWrapper" class="custom-allergy-bar" style="display: none;">
                                        <input type="text" id="txtCustomAllergy" class="admit-input" placeholder="Specify other allergy..." />
                                        <button type="button" class="btn btn-sm btn-danger custom-allergy-add-btn" onclick="AddCustomAllergyTag()">Add</button>
                                    </div>
                                    <div id="customAllergyTags" style="display: contents;"></div>
                                </div>
                            </div>

                            <div class="admit-field full-width">
                                <label for="ddlDietType">INITIAL DIET ASSIGNMENT</label>
                                <select id="ddlDietType">
                                    <option value="">--select--</option>
                                </select>
                                <div class="urgent-diet-wrap" id="urgentDietWrap">
                                    <input type="checkbox" id="chkUrgentDiet" />
                                    <label for="chkUrgentDiet" class="urgent-label">Urgent diet change — notify kitchen immediately</label>
                                </div>
                            </div>

                            <div class="admit-field">
                                <label for="txtMedicalNotes">MEDICAL NOTES</label>
                                <textarea id="txtMedicalNotes" class="fixed-note-box" placeholder="e.g. Post-cardiac admit, low sodium strict"></textarea>
                            </div>
                            <div class="admit-field">
                                <label for="txtDietaryNotes">DIETARY NOTES</label>
                                <textarea id="txtDietaryNotes" class="fixed-note-box" placeholder="e.g. Prefers South Indian cuisine"></textarea>
                            </div>

                            <div class="isolation-row full-width">
                                <div class="isolation-toggle-container">
                                    <label for="chkIsolation" class="isolation-label">Isolation</label>
                                    <label class="switch">
                                        <input type="checkbox" id="chkIsolation" />
                                        <span class="slider"></span>
                                    </label>
                                </div>
                                <div class="isolation-reason-container" id="isolationReasonWrap" style="display: none;">
                                    <label for="txtIsolationReason">Isolation Reason</label>
                                    <input type="text" id="txtIsolationReason" placeholder="Enter isolation reason..." />
                                </div>
                            </div>
                        </div>

                        <div class="modal-action-wrap">
                            <button type="button" class="btn-cancel" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn-submit" onclick="submitPatient();">Admit Patient</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="modal fade" id="patientDetailsModal" tabindex="-1" aria-hidden="true">
            <div class="modal-dialog modal-dialog-slideout">
                <div class="modal-content patient-modal-content">
                    <input type="hidden" id="hdnPatientId" />
                    <div id="npoToast" class="npo-toast">
                        <i class="fa fa-check-circle"></i>
                        <span id="npoToastMessage"></span>
                    </div>
                    <div class="patient-modal-header">
                        <div class="patient-header-left">
                            <div class="patient-avatar">
                                <img src="../images/User.png" alt="Patient">
                            </div>
                            <div>
                                <div id="popupPatientName" class="popup-patient-name"></div>
                                <div class="popup-room-doctor">Room <span id="popupRoomNo"></span> · Under Dr.<span id="popupDoctor"></span></div>
                                <div class="popup-room-doctor popup-meta-sub">
                                    MRN: <b id="popupMRN">-</b> · Passport: <b id="popupPassportNo">-</b> · DOB: <b id="popupDOB">-</b> · Age: <b id="popupAge">-</b>
                                </div>
                                <div id="popupAllergyWrap"></div>
                            </div>
                        </div>
                        <button type="button" class="custom-close-btn" data-bs-dismiss="modal">×</button>
                    </div>
                    <div id="npoBanner" class="npo-banner" style="display: none;">
                        <div class="npo-alert-icon">
                            <i class="fas fa-exclamation-circle"></i>
                            <div class="npo-title">PATIENT ON NPO</div>
                        </div>
                        <div>
                            <div id="npoReasonText" class="npo-reason"></div>
                        </div>
                    </div>
                    <div class="patient-modal-body">
                        <div class="diet-tabs">
                            <button type="button" id="btnDietTab" class="diet-tab active">
                                <i class="fa fa-cutlery"></i>Diet & NPO
                            </button>
                            <button type="button" id="btnClinicalTab" class="diet-tab">
                                <i class="fa fa-heartbeat"></i>Clinical Activity
                            </button>
                        </div>
                        <div id="dietTabContent">
                            <div class="section-title-row">
                                <h5>CURRENT DIETS</h5>
                                <button type="button" class="btn-add-diet"><i class="fa fa-plus"></i>Add diet</button>
                            </div>
                            <div id="popupDietWrap"></div>
                            <div id="addDietPanel" class="add-diet-panel" style="display: none;">
                                <div class="add-diet-title">ADD DIET</div>
                                <div class="diet-form-group">
                                    <label for="ddlNewDietType">Diet type *</label>
                                    <select id="ddlNewDietType" class="diet-form-select">
                                        <option value="">--select--</option>
                                    </select>
                                    <span id="errDietType" class="field-error"></span>
                                </div>
                                <div class="diet-form-group">
                                    <label for="txtDietNotes">Notes (optional)</label>
                                    <textarea id="txtDietNotes" class="diet-form-textarea fixed-note-box" placeholder="e.g. Per Dr. Rao, post-op soft diet for 3 days."></textarea>
                                </div>
                                <div class="diet-form-group">
                                    <label for="txtAssignedBy">Assigned by *</label>
                                    <input type="text" id="txtAssignedBy" class="diet-form-input" readonly />
                                    <span id="errAssignedBy" class="field-error"></span>
                                </div>
                                <div class="replace-row">
                                    <input type="checkbox" id="chkReplaceDiet" />
                                    <div>
                                        <div class="replace-title">Replace all current diets</div>
                                        <div class="replace-subtitle">
                                            Deactivate every other active diet first.
                                            Use this to reset the patient's plan.
                                        </div>
                                    </div>
                                </div>
                                <div class="diet-form-buttons">
                                    <button type="button" id="btnCancelDiet" class="btn-cancel-diet">Cancel</button>
                                    <button type="button" id="btnSaveDiet" class="btn-save-diet" onclick="SaveDiet()">
                                        <i class="fa fa-check-square-o"></i>Add diet
                                    </button>
                                </div>
                            </div>
                            <div class="route-text">
                                <i class="fa fa-map-o"></i>ROUTES TO:<span id="popupKitchenRoute"></span>
                            </div>
                            <div class="npo-header">
                                <h5 id="npoOrderTitle">NPO ORDERS (0 ACTIVE)</h5>
                                <button type="button" class="btn-order-npo"><i class="fa fa-circle-o"></i>Order NPO</button>
                            </div>
                            <div id="npoOrdersContainer"></div>
                            <div id="npoOrderPanel" class="npo-order-panel" style="display: none;">
                                <div class="npo-panel-title">NEW NPO ORDER</div>
                                <div class="npo-form-group">
                                    <label for="txtNpoReason">Reason *</label>
                                    <input type="text" id="txtNpoReason" class="npo-input" placeholder="e.g. Pre-op fasting, OT scheduled 06:00" />
                                </div>
                                <div class="npo-date-row">
                                    <div class="npo-form-group flex-1">
                                        <label for="txtNpoStart">Start at</label>
                                        <input type="datetime-local" id="txtNpoStart" class="npo-input" />
                                        <div class="npo-helper-text">Defaults to now if blank.</div>
                                    </div>
                                    <div class="npo-form-group flex-1">
                                        <label for="txtNpoEnd">End at (optional)</label>
                                        <input type="datetime-local" id="txtNpoEnd" class="npo-input" />
                                        <div class="npo-helper-text">Open-ended NPO if left blank.</div>
                                    </div>
                                </div>
                                <div class="npo-form-group">
                                    <label for="txtNpoNotes">Notes (optional)</label>
                                    <textarea id="txtNpoNotes" class="npo-textarea fixed-note-box"></textarea>
                                </div>
                                <div class="npo-warning-box">
                                    <i class="fa fa-shield"></i>
                                    Any in-flight meal orders overlapping the NPO window
                                    will be auto-cancelled and pending deliveries
                                    will be marked failed.
                                </div>
                                <div class="npo-button-row">
                                    <button type="button" id="btnCancelNpo" class="btn-cancel-npo">Cancel</button>
                                    <button type="button" id="btnSaveNpo" class="btn-save-npo" onclick="SaveNpoOrder()">
                                        <i class="fa fa-circle-o"></i>Order NPO
                                    </button>
                                </div>
                            </div>
                            <div id="npoBox" class="npo-box" style="display: none;">No active NPO. Patient may order meals normally.</div>
                            <div class="history-header" id="toggleDietHistory">
                                <h5><i class="fa fa-calendar-o"></i>Diet assignment history
                                    <span id="historyCount" class="history-count">(0)</span>
                                </h5>
                                <i class="fa fa-angle-down history-arrow"></i>
                            </div>
                            <div id="popupDietHistory" style="display: none;"></div>
                        </div>
                        <div id="clinicalTabContent" style="display: none;">
                            <div class="clinical-title">LAST 20 CLINICAL EVENTS</div>
                            <div class="clinical-empty">
                                <i class="fa fa-heartbeat"></i>
                                <div class="clinical-empty-text">No clinical activity yet.</div>
                            </div>
                        </div>
                    </div>

                    <div class="fasting-section-wrapper">
                        <div class="fasting-header">
                            <h5>FASTING STATUS <span id="fastingStatusBadge" class="fasting-active-badge" style="display: none;">ACTIVE</span></h5>
                            <button type="button" class="btn-manage-fasting" id="btnToggleFasting" onclick="ToggleFastingPanel()">
                                <i class="fa fa-clock-o"></i>Manage Fasting
                            </button>
                        </div>

                        <div id="fastingPanel" class="npo-order-panel fasting-manage-panel" style="display: none;">
                            <div class="fasting-toggle-wrap">
                                <label for="chkManageFasting" class="fasting-label">IS FASTING</label>
                                <label class="switch">
                                    <input type="checkbox" id="chkManageFasting" onchange="toggleManageFastingDateTime()" />
                                    <span class="slider"></span>
                                </label>
                                <span class="fasting-status-text" id="lblManageFastingStatus">No</span>
                            </div>

                            <div id="manageFastingDateTimeWrap" class="fasting-datetime-wrap manage-fasting-fields" style="display: none;">
                                <div class="fasting-input-group">
                                    <label for="txtManageFastStart" class="fasting-input-label">Start at</label>
                                    <input type="datetime-local" id="txtManageFastStart" class="fasting-datetime-input" />
                                </div>

                                <div class="fasting-input-group">
                                    <label for="txtManageFastEnd" class="fasting-input-label">End at (optional)</label>
                                    <input type="datetime-local" id="txtManageFastEnd" class="fasting-datetime-input" />
                                </div>

                                <div class="fasting-input-group fasting-menu-full">
                                    <label class="fasting-input-label">Fasting Menu (Optional)</label>
                                    <div class="custom-multiselect" id="fastingMenuMultiselect">
                                        <div class="multiselect-trigger" onclick="toggleFastingMenuDropdown(event)">
                                            <span id="fastingMenuLabel" class="placeholder">--select--</span>
                                            <span class="arrow">&#9660;</span>
                                        </div>
                                        <div class="multiselect-menu" id="fastingMenuMenu">
                                            <div class="multiselect-search-wrap">
                                                <input type="text" id="txtSearchFastingMenu" class="multiselect-search" placeholder="Search menu..." onkeyup="filterFastingMenuOptions()">
                                            </div>
                                            <div class="multiselect-options" id="fastingMenuOptions"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="npo-button-row">
                                <button type="button" id="btnCancelFasting" class="btn-cancel-npo" onclick="ToggleFastingPanel()">Cancel</button>
                                <button type="button" class="btn-save-npo btn-save-fasting" onclick="SaveManageFasting()">
                                    <i class="fa fa-check"></i>Save Fasting
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="patient-modal-footer">
                        <button type="button" class="btn-close-popup" data-bs-dismiss="modal">Close</button>
                    </div>
                </div>
            </div>
        </div>

        <div class="modal fade" id="liftNpoModal" tabindex="-1">
            <div class="modal-dialog modal-dialog-centered">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5><i class="fa fa-exclamation-circle text-danger"></i>Lift NPO Order</h5>
                        <button type="button" class="custom-close-btn" data-bs-dismiss="modal">×</button>
                    </div>
                    <div class="modal-body">
                        <label for="txtLiftNpoNotes">Optional note explaining why the NPO is being lifted (leave blank to skip):</label>
                        <textarea id="txtLiftNpoNotes" class="form-control fixed-note-box"></textarea>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                        <button type="button" class="btn btn-success" onclick="LiftNpoOrder()">OK</button>
                    </div>
                </div>
            </div>
        </div>

        <div class="food-order-overlay" id="foodOrderOverlay">
            <div class="food-modal">
                <button type="button" class="food-modal-close" onclick="closeFoodOrder()">✕</button>

                <div class="food-header">
                    <div>
                        <h3>
                            <img src="../images/food-order.png" alt="Food Order">
                            Food Order
                        </h3>
                    </div>
                    <div class="prebook-section">
                        <span>PRE-BOOK</span>
                        <label class="switch">
                            <input type="checkbox" id="chkPreBook" onchange="onPreBookToggle()">
                            <span class="slider"></span>
                        </label>
                    </div>
                </div>

                <div class="preorder-chip" id="preorderChip" style="display: none;" onclick="toggleDatePicker(event)">
                    <img src="../images/calendar.png" alt="Calendar" class="preorder-cal-icon">
                    <span id="lblOrderDate">Pre-order for Tomorrow</span>
                    <img src="../images/arrow-down.png" alt="Dropdown" id="calendarDropdownArrow" class="preorder-cal-icon">
                    <div class="preorder-date-dropdown" id="preorderDateDropdown" onclick="event.stopPropagation();">
                        <div class="date-picker-header">
                            <button type="button" class="date-nav-btn" onclick="changeMonth(-1, event)">‹</button>
                            <span id="datePickerMonth"></span>
                            <button type="button" class="date-nav-btn" onclick="changeMonth(1, event)">›</button>
                        </div>
                        <div class="date-picker-grid" id="datePickerGrid"></div>
                    </div>
                </div>

                <div class="food-subtitle">Switch between meal tabs to plan each course. All 5 meals submit together.</div>

                <div class="diet-allergy-pills" id="dietAllergyPills">
                    <span class="diet-pill hidden" id="dietPill">Cardiac Diet</span>
                    <span class="allergy-pill hidden" id="allergyPill">Allergic to dairy</span>
                </div>

                <div class="food-form-row">
                    <div class="form-group">
                        <label for="ddlRoomNo">Room No</label>
                        <select class="form-control" id="ddlRoomNo" onchange="onRoomChange()">
                            <option value="">--select--</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="txtFoodPatientName">Patient Name</label>
                        <input type="text" class="form-control" id="txtFoodPatientName" placeholder="Enter Patient Name" oninput="onPatientNameChange()">
                    </div>
                </div>

                <div class="meal-tabs-wrapper">
                    <div class="meal-tabs" id="mealTabs"></div>
                </div>

                <div id="defaultSelectedWrapper">
                    <div class="default-selected-label" onclick="toggleDefaultSelected()">
                        <div class="label-left">
                            <div class="label-icon">
                                <img src="../images/default-food.png" alt="Food">
                            </div>
                            <div class="label-text-wrapper">
                                <span class="label-text">Today's selection</span>
                                <span class="label-badge">SELECTED</span>
                            </div>
                        </div>
                        <div class="label-right">
                            <span class="label-action">
                                <span class="action-text">View All</span>
                                <img src="../images/arrow-down.png" alt="Toggle" class="action-arrow" id="defaultSelectedArrow">
                            </span>
                        </div>
                    </div>

                    <div id="defaultSelectedSection">
                        <div id="defaultSelectedContent" class="default-selected-content">
                            <div id="defaultSelectedList" class="default-selected-list"></div>
                        </div>
                    </div>
                </div>

                <div class="recommended-container">
                    <div class="recommended-header" onclick="toggleRecommendedSection()">
                        <img src="../images/sparkles.png" alt="Sparkles" class="sparkle-icon">
                        <span class="header-title">Recommended for You</span>
                        <span class="count-badge">(0)</span>
                        <img src="../images/arrow-down.png" alt="Toggle" class="arrow-toggle">
                    </div>
                    <div class="recommended-grid hidden" id="recommendedGrid"></div>
                </div>

                <div class="meal-section-header">
                    <h5 id="mealSectionTitle">Breakfast</h5>
                    <div class="search-box">
                        <img src="../images/search-icon.png" alt="Search">
                        <input type="text" id="searchFoodInput" placeholder="Search food items..." oninput="filterFoodItems()">
                    </div>
                    <span class="items-selected-badge" id="itemsSelectedBadge" style="display: none;"></span>
                </div>

                <div class="food-grid" id="foodGrid"></div>

                <div class="food-form-row">
                    <div class="form-group">
                        <label for="txtRequestorName">Requestor Name</label>
                        <input type="text" class="form-control" id="txtRequestorName" placeholder="Enter Requestor Name">
                    </div>
                    <div class="form-group">
                        <label for="txtInstruction">Special Instructions</label>
                        <textarea rows="1" class="form-control fixed-note-box" id="txtInstruction" placeholder="Less Salt, No Sugar, Extra Spoon..."></textarea>
                    </div>
                </div>

                <div class="food-footer">
                    <button type="button" class="btn-review" id="btnReview" disabled onclick="submitFoodOrder()">
                        <img src="../images/cart-icon.png" alt="Cart">
                        <span id="reviewBtnLabel">Submit</span>
                        <img src="../images/arrow-right.png" alt="Arrow">
                    </button>
                </div>
            </div>
        </div>

        <div class="cancel-modal-overlay" id="deleteModalOverlay"></div>
        <div class="cancel-modal" id="deleteModalnew">
            <div class="cancel-modal-content">
                <div class="cancel-modal-header">
                    <h3 id="deleteModalTitle">Remove Today's Selected Menu?</h3>
                </div>
                <div class="cancel-modal-body">
                    <p>Are you sure you want to remove "<strong id="deleteUserName" class="user-name-highlight"></strong>" from today's selected menu?</p>
                </div>
                <div class="cancel-modal-footer">
                    <button type="button" class="btn btn-secondary" id="btnKeepUser">Cancel</button>
                    <button type="button" class="btn btn-danger" id="btnYesDelete">Yes, remove menu</button>
                </div>
            </div>
        </div>

        <div class="dash-toast-notification" id="dashToastNotification">
            <i class="fas fa-check-circle"></i>
            <span id="dashToastMessage"></span>
            <button type="button" class="toast-close" onclick="HideDashToast();">&times;</button>
        </div>

        <script src="../js/bootstrap.bundle.min.js"></script>
        <script src="../js/jquery.sumoselect.min.js"></script>
        <script src="../js/style.js"></script>
    </form>
</body>

</html>